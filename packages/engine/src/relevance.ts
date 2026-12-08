import type { BlockDiff, RelevanceOutcome, Verdict } from "@diffwise/types";
import { judgeChange } from "ai-caller";
import { compileGoalMatcher, diffSignature, filterDiffByMatcher, isEmptyDiff } from "change-lib";
import { sha256Hex } from "utils";
import { describeDiff } from "./event-mapper";
import { type FunnelRecorder, monitorScope } from "./stats";
import type { EngineConfig, EngineLogger, EngineStore, MonitorRecord, PageState } from "./types";

export class RelevanceUnavailableError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : "Relevance judge unavailable");
    this.name = "RelevanceUnavailableError";
  }
}

const EMPTY_DIFF: BlockDiff = { added: [], removed: [], modified: [] };

const irrelevant = (): RelevanceOutcome => ({
  stage: "lexical",
  verdict: { relevant: false, confidence: 1, importance: "low", summary: "" },
  matchedDiff: EMPTY_DIFF,
  costMicroUsd: 0,
});

const fallbackVerdict = (diff: BlockDiff): Verdict => ({
  relevant: true,
  confidence: 0.5,
  importance: "medium",
  summary: describeDiff(diff),
});

export interface RelevanceDeps {
  store: Pick<EngineStore, "getVerdict" | "putVerdict">;
  config: EngineConfig["llm"];
  stats: FunnelRecorder;
  logger: EngineLogger;
}

export const createRelevanceEvaluator = ({ store, config, stats, logger }: RelevanceDeps) => {
  const runJudge = async (monitor: MonitorRecord, page: Pick<PageState, "id" | "url">, diff: BlockDiff, model: string, reasoning: boolean) => {
    try {
      const result = await judgeChange({ model, reasoning, goal: monitor.goal, spec: monitor.goalSpec, url: page.url, diff });
      stats.increment("llm_cost_microusd", monitorScope(page.id, monitor.id), result.usage.costMicroUsd);
      return result;
    } catch (error) {
      throw new RelevanceUnavailableError(error);
    }
  };

  const evaluate = async (monitor: MonitorRecord, page: Pick<PageState, "id" | "url">, diff: BlockDiff): Promise<RelevanceOutcome> => {
    const scope = monitorScope(page.id, monitor.id);
    const matched = filterDiffByMatcher(diff, compileGoalMatcher(monitor.goalSpec));
    if (isEmptyDiff(matched)) return irrelevant();
    stats.increment("lexical_pass", scope);

    const cacheKey = sha256Hex(`${monitor.goalHash}|${diffSignature(matched)}`);
    const cached = await store.getVerdict(cacheKey);
    if (cached) {
      stats.increment("cache_hits", scope);
      return { stage: "cache", verdict: cached, matchedDiff: matched, costMicroUsd: 0 };
    }

    if (!config.enabled) {
      return { stage: "fallback", verdict: fallbackVerdict(matched), matchedDiff: matched, costMicroUsd: 0 };
    }

    stats.increment("judge_calls", scope);
    const first = await runJudge(monitor, page, matched, config.judgeModel, false);
    let verdict = first.verdict;
    let cost = first.usage.costMicroUsd;
    let stage: RelevanceOutcome["stage"] = "judge";

    if (!verdict || verdict.confidence < config.escalationThreshold) {
      stats.increment("escalations", scope);
      const second = await runJudge(monitor, page, matched, config.escalationModel, true);
      cost += second.usage.costMicroUsd;
      if (second.verdict) {
        verdict = second.verdict;
        stage = "escalation";
      }
    }

    if (!verdict) {
      logger.warn({ monitorId: monitor.id }, "judges returned no verdict, alerting conservatively");
      return { stage: "fallback", verdict: fallbackVerdict(matched), matchedDiff: matched, costMicroUsd: cost };
    }

    await store.putVerdict(cacheKey, verdict);
    return { stage, verdict, matchedDiff: matched, costMicroUsd: cost };
  };

  return { evaluate };
};

export type RelevanceEvaluator = ReturnType<typeof createRelevanceEvaluator>;
