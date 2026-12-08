import type { Block, BlockDiff, ChangeObservation, RelevanceOutcome } from "@tripwire/types";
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
import type { HostRateLimiter, PageFetcher, PageFetchResult, RobotsPolicy } from "crawler-lib";
import { FetchError, mapWithConcurrency, sleep, withJitter } from "utils";
import { describeDiff, toEventChanges } from "./event-mapper";
import { RelevanceUnavailableError, type RelevanceEvaluator } from "./relevance";
import type { FunnelRecorder } from "./stats";
import type { EngineConfig, EngineHooks, EngineLogger, EngineStore, MonitorRecord, PageState, PageUpdate } from "./types";

const MONITOR_EVALUATION_CONCURRENCY = 4;
const ROBOTS_BLOCKED = "Blocked by robots.txt";

export interface CheckerDeps {
  store: EngineStore;
  config: EngineConfig;
  fetcher: PageFetcher;
  robots: RobotsPolicy;
  limiter: HostRateLimiter;
  relevance: RelevanceEvaluator;
  stats: FunnelRecorder;
  logger: EngineLogger;
  hooks: EngineHooks;
}

const secondsFromNow = (seconds: number): Date => new Date(Date.now() + seconds * 1000);

export const createChecker = (deps: CheckerDeps) => {
  const { store, config, stats, logger } = deps;

  const intervalBounds = (page: PageState) => ({
    minSec: config.schedule.minIntervalSec,
    maxSec: Math.max(
      config.schedule.minIntervalSec,
      Math.min(config.schedule.maxIntervalSec, page.maxIntervalSec ?? Number.POSITIVE_INFINITY),
    ),
  });

  const scheduleNext = (page: PageState, observations: ChangeObservation[]): Pick<PageUpdate, "changeRate" | "nextCheckAt"> => {
    const rate = estimateChangeRate(observations);
    const interval = nextIntervalSec(rate, config.schedule.targetChangeProbability, intervalBounds(page));
    return { changeRate: rate, nextCheckAt: secondsFromNow(withJitter(interval, 0.1)) };
  };

  const observe = (page: PageState, changed: boolean): ChangeObservation[] => {
    if (!page.lastCheckedAt) return page.observations;
    const intervalSec = Math.max(1, Math.round((Date.now() - new Date(page.lastCheckedAt).getTime()) / 1000));
    return appendObservation(page.observations, { intervalSec, changed });
  };

  const fetchHtml = async (page: PageState, conditional: boolean): Promise<PageFetchResult> => {
    const decision = await deps.robots.check(page.url);
    if (!decision.allowed) throw new FetchError(ROBOTS_BLOCKED, false, 403);
    await deps.limiter.acquire(page.host, decision.crawlDelayMs);
    return deps.fetcher.fetch(page.url, conditional ? { etag: page.etag, lastModified: page.lastModified } : undefined);
  };

  const handleFailure = async (page: PageState, error: unknown): Promise<void> => {
    const failures = page.consecutiveFailures + 1;
    const message = error instanceof Error ? error.message : "Unknown error";
    stats.increment(message === ROBOTS_BLOCKED ? "robots_blocked" : "fetch_failed");
    await store.updatePage(page.id, {
      consecutiveFailures: failures,
      lastError: message.slice(0, 500),
      status: failures >= config.checks.failureLimit ? "failed" : "active",
      nextCheckAt: secondsFromNow(withJitter(failureBackoffSec(failures, intervalBounds(page)), 0.1)),
    });
    logger.warn({ pageId: page.id, url: page.url, failures, err: message }, "page check failed");
  };

  const baseline = async (page: PageState, first: Block[], etag: string | null, lastModified: string | null): Promise<void> => {
    await sleep(config.fetch.probeDelayMs);
    const probe = await fetchHtml(page, false);
    const second = probe.kind === "ok" ? extractBlocks(probe.html) : first;
    const noise = learnFromProbe(page.noise, first, second);
    stats.increment("baselined");
    await store.updatePage(page.id, {
      blocks: second,
      noise,
      fingerprint: fingerprintBlocks(filterNoise(noise, second)),
      etag,
      lastModified,
      consecutiveFailures: 0,
      lastError: null,
      lastCheckedAt: new Date(),
      ...scheduleNext(page, page.observations),
    });
  };

  const recordUnchanged = async (page: PageState, patch: PageUpdate): Promise<void> => {
    const observations = observe(page, false);
    await store.updatePage(page.id, {
      ...patch,
      observations,
      consecutiveFailures: 0,
      lastError: null,
      lastCheckedAt: new Date(),
      ...scheduleNext(page, observations),
    });
  };

  const evaluateMonitors = async (page: PageState, diff: BlockDiff) => {
    const monitors = await store.activeMonitorsForPage(page.id);
    return mapWithConcurrency(monitors, MONITOR_EVALUATION_CONCURRENCY, async (monitor) => ({
      monitor,
      outcome: await deps.relevance.evaluate(monitor, page.url, diff),
    }));
  };

  const publish = async (monitor: MonitorRecord, page: PageState, outcome: RelevanceOutcome): Promise<void> => {
    const event = await store.recordEvent({
      monitor,
      page,
      summary: outcome.verdict.summary || describeDiff(outcome.matchedDiff),
      importance: outcome.verdict.importance,
      confidence: outcome.verdict.confidence,
      stage: outcome.stage,
      changes: toEventChanges(outcome.matchedDiff),
    });
    stats.increment("alerts");
    if (deps.hooks.onEvent) {
      await Promise.resolve(deps.hooks.onEvent(event, monitor)).catch((error: unknown) =>
        logger.error({ err: error, eventId: event.id }, "event hook failed"),
      );
    }
  };

  const run = async (page: PageState): Promise<void> => {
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

    const noise = page.noise ?? {};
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
    let outcomes: Array<{ monitor: MonitorRecord; outcome: RelevanceOutcome }>;
    try {
      outcomes = await evaluateMonitors(page, diff);
    } catch (error) {
      if (!(error instanceof RelevanceUnavailableError)) throw error;
      logger.warn({ pageId: page.id, err: error.message }, "relevance unavailable, retrying later");
      await store.updatePage(page.id, { nextCheckAt: secondsFromNow(config.schedule.minIntervalSec) });
      return;
    }

    if (outcomes.some(({ outcome }) => outcome.stage !== "lexical")) stats.increment("matched_changes");
    if (outcomes.some(({ outcome }) => outcome.stage === "judge" || outcome.stage === "escalation")) stats.increment("judged_changes");
    if (outcomes.some(({ outcome }) => outcome.verdict.relevant)) stats.increment("alerted_changes");

    const relevantKeys = new Set<string>();
    for (const { monitor, outcome } of outcomes) {
      if (!outcome.verdict.relevant) continue;
      for (const key of changedKeys(outcome.matchedDiff)) relevantKeys.add(key);
      await publish(monitor, page, outcome);
    }
    const irrelevantKeys = new Set([...changedKeys(diff)].filter((key) => !relevantKeys.has(key)));
    const observations = observe(page, true);

    await store.updatePage(page.id, {
      blocks: current,
      fingerprint,
      noise: observeChange(noise, previousFiltered, currentFiltered, irrelevantKeys),
      etag: result.etag,
      lastModified: result.lastModified,
      observations,
      consecutiveFailures: 0,
      lastError: null,
      lastCheckedAt: new Date(),
      lastChangedAt: new Date(),
      ...scheduleNext(page, observations),
    });
  };

  return { run };
};
