import type { BlockDiff, RelevanceOutcome, Verdict } from "@tripwire/types";
import { judgeChange } from "ai-caller";
import { compileGoalMatcher, diffSignature, filterDiffByMatcher, isEmptyDiff } from "change-lib";
import { sha256Hex } from "utils";
import { describeDiff } from "./event-mapper";
import type { FunnelRecorder } from "./stats";
import type { EngineConfig, EngineLogger, EngineStore, MonitorRecord } from "./types";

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
  const runJudge = async (monitor: MonitorRecord, url: string, diff: BlockDiff, model: string, reasoning: boolean) => {
    try {
      const result = await judgeChange({ model, reasoning, goal: monitor.goal, spec: monitor.goalSpec, url, diff });
      stats.increment("llm_cost_microusd", result.usage.costMicroUsd);
      return result;
    } catch (error) {
      throw new RelevanceUnavailableError(error);
    }
  };

  const evaluate = async (monitor: MonitorRecord, url: string, diff: BlockDiff): Promise<RelevanceOutcome> => {
    const matched = filterDiffByMatcher(diff, compileGoalMatcher(monitor.goalSpec));
    if (isEmptyDiff(matched)) return irrelevant();
    stats.increment("lexical_pass");

    const cacheKey = sha256Hex(`${monitor.goalHash}|${diffSignature(matched)}`);
    const cached = await store.getVerdict(cacheKey);
    if (cached) {
      stats.increment("cache_hits");
      return { stage: "cache", verdict: cached, matchedDiff: matched, costMicroUsd: 0 };
    }

    if (!config.enabled) {
      return { stage: "fallback", verdict: fallbackVerdict(matched), matchedDiff: matched, costMicroUsd: 0 };
    }

    stats.increment("judge_calls");
    const first = await runJudge(monitor, url, matched, config.judgeModel, false);
    let verdict = first.verdict;
    let cost = first.usage.costMicroUsd;
    let stage: RelevanceOutcome["stage"] = "judge";

    if (!verdict || verdict.confidence < config.escalationThreshold) {
      stats.increment("escalations");
      const second = await runJudge(monitor, url, matched, config.escalationModel, true);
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
