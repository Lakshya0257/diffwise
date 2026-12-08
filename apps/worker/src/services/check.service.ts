import type { Block, ChangeObservation, NoiseState, RelevanceOutcome } from "@tripwire/types";
import {
  appendObservation,
  changedKeys,
  diffBlocks,
  estimateChangeRate,
  extractBlocks,
  failureBackoffSec,
  filterNoise,
  fingerprintBlocks,
  isEmptyDiff,
  learnFromProbe,
  nextIntervalSec,
  observeChange,
} from "change-lib";
import type { PageFetchResult } from "crawler-lib";
import type { Page } from "postgres-lib";
import { FetchError, logger, mapWithConcurrency, sleep, withJitter } from "utils";
import { workerConfig } from "@/config";
import { hostRateLimiter, pageFetcher, robotsPolicy } from "@/config/http";
import { eventService } from "./event.service";
import { monitorService } from "./monitor.service";
import { pageService } from "./page.service";
import { RelevanceUnavailableError, relevanceService } from "./relevance.service";
import { statsService } from "./stats.service";

const MONITOR_EVALUATION_CONCURRENCY = 4;

const secondsFromNow = (seconds: number): Date => new Date(Date.now() + seconds * 1000);

export const checkService = () => {
  const stats = statsService();
  const pages = pageService();

  const intervalBounds = (page: Page) => ({
    minSec: workerConfig.schedule.minIntervalSec,
    maxSec: Math.max(
      workerConfig.schedule.minIntervalSec,
      Math.min(workerConfig.schedule.maxIntervalSec, page.maxIntervalSec ?? Number.POSITIVE_INFINITY),
    ),
  });

  const scheduleNext = (page: Page, observations: ChangeObservation[]) => {
    const rate = estimateChangeRate(observations);
    const interval = nextIntervalSec(rate, workerConfig.schedule.targetChangeProbability, intervalBounds(page));
    return { changeRate: rate, nextCheckAt: secondsFromNow(withJitter(interval, 0.1)) };
  };

  const observe = (page: Page, changed: boolean): ChangeObservation[] => {
    if (!page.lastCheckedAt) return page.observations;
    const intervalSec = Math.max(1, Math.round((Date.now() - new Date(page.lastCheckedAt).getTime()) / 1000));
    return appendObservation(page.observations, { intervalSec, changed });
  };

  const fetchHtml = async (page: Page, conditional: boolean): Promise<PageFetchResult> => {
    const decision = await robotsPolicy.check(page.url);
    if (!decision.allowed) throw new FetchError("Blocked by robots.txt", false, 403);
    await hostRateLimiter.acquire(page.host, decision.crawlDelayMs);
    return pageFetcher.fetch(page.url, conditional ? { etag: page.etag, lastModified: page.lastModified } : undefined);
  };

  const handleFailure = async (page: Page, error: unknown): Promise<void> => {
    const failures = page.consecutiveFailures + 1;
    const message = error instanceof Error ? error.message : "Unknown error";
    const blockedByRobots = message === "Blocked by robots.txt";
    stats.increment(blockedByRobots ? "robots_blocked" : "fetch_failed");
    const exhausted = failures >= workerConfig.checks.failureLimit;
    await pages.completeCheck(page.id, {
      consecutiveFailures: failures,
      lastError: message.slice(0, 500),
      status: exhausted ? "failed" : "active",
      nextCheckAt: secondsFromNow(withJitter(failureBackoffSec(failures, intervalBounds(page)), 0.1)),
    });
    logger.warn({ pageId: page.id, url: page.url, failures, err: message }, "page check failed");
  };

  const baseline = async (page: Page, first: Block[], etag: string | null, lastModified: string | null): Promise<void> => {
    await sleep(workerConfig.fetch.probeDelayMs);
    const probe = await fetchHtml(page, false);
    const second = probe.kind === "ok" ? extractBlocks(probe.html) : first;
    const noise = learnFromProbe(page.noise, first, second);
    stats.increment("baselined");
    await pages.completeCheck(page.id, {
      blocks: second as never,
      noise: noise as never,
      fingerprint: fingerprintBlocks(filterNoise(noise, second)),
      etag,
      lastModified,
      consecutiveFailures: 0,
      lastError: null,
      lastCheckedAt: new Date(),
      ...scheduleNext(page, page.observations),
    });
  };

  const recordUnchanged = async (
    page: Page,
    patch: { blocks?: Block[]; fingerprint?: string; etag?: string | null; lastModified?: string | null },
  ) => {
    const observations = observe(page, false);
    await pages.completeCheck(page.id, {
      ...(patch.blocks ? { blocks: patch.blocks as never } : {}),
      ...(patch.fingerprint ? { fingerprint: patch.fingerprint } : {}),
      ...(patch.etag !== undefined ? { etag: patch.etag } : {}),
      ...(patch.lastModified !== undefined ? { lastModified: patch.lastModified } : {}),
      observations: observations as never,
      consecutiveFailures: 0,
      lastError: null,
      lastCheckedAt: new Date(),
      ...scheduleNext(page, observations),
    });
  };

  const evaluateMonitors = async (page: Page, diff: ReturnType<typeof diffBlocks>) => {
    const monitors = await monitorService().getActiveMonitorsForPage(page.id);
    const relevance = relevanceService();
    const outcomes = await mapWithConcurrency(monitors, MONITOR_EVALUATION_CONCURRENCY, async (monitor) => ({
      monitor,
      outcome: await relevance.evaluate(monitor, page.url, diff),
    }));
    return outcomes;
  };

  const run = async (page: Page): Promise<void> => {
    stats.increment("checks");
    let result: PageFetchResult;
    try {
      result = await fetchHtml(page, page.blocks !== null);
    } catch (error) {
      await handleFailure(page, error);
      return;
    }

    if (result.kind === "not_modified") {
      stats.increment("not_modified");
      await recordUnchanged(page, {});
      return;
    }

    const current = extractBlocks(result.html);
    if (!page.blocks) {
      try {
        await baseline(page, current, result.etag, result.lastModified);
      } catch (error) {
        await handleFailure(page, error);
      }
      return;
    }

    const noise: NoiseState = page.noise ?? {};
    const previousFiltered = filterNoise(noise, page.blocks);
    const currentFiltered = filterNoise(noise, current);
    const fingerprint = fingerprintBlocks(currentFiltered);
    const diff = fingerprint === page.fingerprint ? null : diffBlocks(previousFiltered, currentFiltered);

    if (!diff || isEmptyDiff(diff)) {
      const rawChanged = fingerprintBlocks(current) !== fingerprintBlocks(page.blocks);
      stats.increment(rawChanged ? "noise_only" : "unchanged");
      await recordUnchanged(page, { blocks: current, fingerprint, etag: result.etag, lastModified: result.lastModified });
      return;
    }

    stats.increment("changed");
    let outcomes: Array<{ monitor: Awaited<ReturnType<typeof evaluateMonitors>>[number]["monitor"]; outcome: RelevanceOutcome }>;
    try {
      outcomes = await evaluateMonitors(page, diff);
    } catch (error) {
      if (!(error instanceof RelevanceUnavailableError)) throw error;
      logger.warn({ pageId: page.id, err: error.message }, "relevance unavailable, retrying later");
      await pages.completeCheck(page.id, { nextCheckAt: secondsFromNow(workerConfig.schedule.minIntervalSec) });
      return;
    }

    const passedLexical = outcomes.filter(({ outcome }) => outcome.stage !== "lexical");
    const usedModel = outcomes.some(({ outcome }) => outcome.costMicroUsd > 0 || outcome.stage === "judge" || outcome.stage === "escalation");
    const alerted = outcomes.some(({ outcome }) => outcome.verdict.relevant);
    if (passedLexical.length > 0) stats.increment("matched_changes");
    if (usedModel) stats.increment("judged_changes");
    if (alerted) stats.increment("alerted_changes");

    const relevantKeys = new Set<string>();
    for (const { monitor, outcome } of outcomes) {
      if (!outcome.verdict.relevant) continue;
      for (const key of changedKeys(outcome.matchedDiff)) relevantKeys.add(key);
      await eventService().recordEvent(monitor, page, outcome);
      stats.increment("alerts");
    }
    const irrelevantKeys = new Set([...changedKeys(diff)].filter((key) => !relevantKeys.has(key)));
    const observations = observe(page, true);

    await pages.completeCheck(page.id, {
      blocks: current as never,
      fingerprint,
      noise: observeChange(noise, previousFiltered, currentFiltered, irrelevantKeys) as never,
      etag: result.etag,
      lastModified: result.lastModified,
      observations: observations as never,
      consecutiveFailures: 0,
      lastError: null,
      lastCheckedAt: new Date(),
      lastChangedAt: new Date(),
      ...scheduleNext(page, observations),
    });
  };

  return { run };
};
