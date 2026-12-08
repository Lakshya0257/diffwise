import type { Block, BlockDiff, ChangeObservation, RelevanceOutcome } from "@diffwise/types";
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
import { type FunnelRecorder, monitorScope, pageScope } from "./stats";
import type { CheckReport, EngineConfig, EngineHooks, EngineLogger, EngineStore, MonitorRecord, PageState, PageUpdate } from "./types";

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

  const report = (page: PageState, kind: CheckReport["kind"], extra: Omit<CheckReport, "page" | "kind"> = {}): void => {
    try {
      deps.hooks.onCheck?.({ page: { id: page.id, url: page.url }, kind, ...extra });
    } catch (error) {
      logger.error({ err: error, pageId: page.id }, "check hook failed");
    }
  };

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
    stats.increment(message === ROBOTS_BLOCKED ? "robots_blocked" : "fetch_failed", pageScope(page.id));
    const nextCheckAt = secondsFromNow(withJitter(failureBackoffSec(failures, intervalBounds(page)), 0.1));
    await store.updatePage(page.id, {
      consecutiveFailures: failures,
      lastError: message.slice(0, 500),
      status: failures >= config.checks.failureLimit ? "failed" : "active",
      nextCheckAt,
    });
    report(page, "failed", { error: message, nextCheckAt });
    logger.warn({ pageId: page.id, url: page.url, failures, err: message }, "page check failed");
  };

  const baseline = async (page: PageState, first: Block[], etag: string | null, lastModified: string | null): Promise<void> => {
    await sleep(config.fetch.probeDelayMs);
    const probe = await fetchHtml(page, false);
    const second = probe.kind === "ok" ? extractBlocks(probe.html) : first;
    const noise = learnFromProbe(page.noise, first, second);
    stats.increment("baselined", pageScope(page.id));
    const schedule = scheduleNext(page, page.observations);
    await store.updatePage(page.id, {
      blocks: second,
      noise,
      fingerprint: fingerprintBlocks(filterNoise(noise, second)),
      etag,
      lastModified,
      consecutiveFailures: 0,
      lastError: null,
      lastCheckedAt: new Date(),
      ...schedule,
    });
    report(page, "baselined", { learnedNoise: Object.keys(noise).length, nextCheckAt: schedule.nextCheckAt });
  };

  const recordUnchanged = async (page: PageState, kind: CheckReport["kind"], patch: PageUpdate): Promise<void> => {
    const observations = observe(page, false);
    const schedule = scheduleNext(page, observations);
    await store.updatePage(page.id, {
      ...patch,
      observations,
      consecutiveFailures: 0,
      lastError: null,
      lastCheckedAt: new Date(),
      ...schedule,
    });
    report(page, kind, { nextCheckAt: schedule.nextCheckAt });
  };

  const evaluateMonitors = async (page: PageState, diff: BlockDiff) => {
    const monitors = await store.activeMonitorsForPage(page.id);
    return mapWithConcurrency(monitors, MONITOR_EVALUATION_CONCURRENCY, async (monitor) => ({
      monitor,
      outcome: await deps.relevance.evaluate(monitor, page, diff),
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
    stats.increment("alerts", monitorScope(page.id, monitor.id));
    if (deps.hooks.onEvent) {
      await Promise.resolve(deps.hooks.onEvent(event, monitor)).catch((error: unknown) =>
        logger.error({ err: error, eventId: event.id }, "event hook failed"),
      );
    }
  };

  const run = async (page: PageState): Promise<void> => {
    stats.increment("checks", pageScope(page.id));
    let result: PageFetchResult;
    try {
      result = await fetchHtml(page, page.blocks !== null);
    } catch (error) {
      await handleFailure(page, error);
      return;
    }

    if (result.kind === "not_modified") {
      stats.increment("not_modified", pageScope(page.id));
      await recordUnchanged(page, "not_modified", {});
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
      const kind = rawChanged ? "noise_only" : "unchanged";
      stats.increment(kind, pageScope(page.id));
      await recordUnchanged(page, kind, { blocks: current, fingerprint, etag: result.etag, lastModified: result.lastModified });
      return;
    }

    stats.increment("changed", pageScope(page.id));
    let outcomes: Array<{ monitor: MonitorRecord; outcome: RelevanceOutcome }>;
    try {
      outcomes = await evaluateMonitors(page, diff);
    } catch (error) {
      if (!(error instanceof RelevanceUnavailableError)) throw error;
      logger.warn({ pageId: page.id, err: error.message }, "relevance unavailable, retrying later");
      const nextCheckAt = secondsFromNow(config.schedule.minIntervalSec);
      await store.updatePage(page.id, { nextCheckAt });
      report(page, "deferred", { error: error.message, nextCheckAt });
      return;
    }

    if (outcomes.some(({ outcome }) => outcome.stage !== "lexical")) stats.increment("matched_changes", pageScope(page.id));
    if (outcomes.some(({ outcome }) => outcome.stage === "judge" || outcome.stage === "escalation")) stats.increment("judged_changes", pageScope(page.id));
    if (outcomes.some(({ outcome }) => outcome.verdict.relevant)) stats.increment("alerted_changes", pageScope(page.id));

    const relevantKeys = new Set<string>();
    let alerts = 0;
    for (const { monitor, outcome } of outcomes) {
      if (!outcome.verdict.relevant) continue;
      alerts++;
      for (const key of changedKeys(outcome.matchedDiff)) relevantKeys.add(key);
      await publish(monitor, page, outcome);
    }
    const irrelevantKeys = new Set([...changedKeys(diff)].filter((key) => !relevantKeys.has(key)));
    const observations = observe(page, true);
    const schedule = scheduleNext(page, observations);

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
      ...schedule,
    });
    report(page, "changed", { alerts, nextCheckAt: schedule.nextCheckAt });
  };

  return { run };
};
