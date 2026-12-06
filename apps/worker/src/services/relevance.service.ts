import { judgeChange } from "ai-caller";
import type { BlockDiff, RelevanceOutcome, Verdict } from "@tripwire/types";
import { compileGoalMatcher, diffSignature, filterDiffByMatcher, isEmptyDiff } from "change-lib";
import type { Monitor } from "postgres-lib";
import { logger, sha256Hex } from "utils";
import { workerConfig } from "@/config";
import { describeDiff } from "@/utils/event-mapper";
import { statsService } from "./stats.service";
import { verdictCacheService } from "./verdict-cache.service";

export class RelevanceUnavailableError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : "Relevance judge unavailable");
    this.name = "RelevanceUnavailableError";
  }
}

const EMPTY_DIFF: BlockDiff = { added: [], removed: [], modified: [] };

const irrelevant = (stage: RelevanceOutcome["stage"]): RelevanceOutcome => ({
  stage,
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

export const relevanceService = () => {
  const stats = statsService();
  const cache = verdictCacheService();

  const runJudge = async (monitor: Monitor, url: string, diff: BlockDiff, model: string, effort: "low" | "medium") => {
    try {
      const result = await judgeChange({ model, effort, goal: monitor.goal, spec: monitor.goalSpec, url, diff });
      stats.increment("llm_cost_microusd", result.usage.costMicroUsd);
      return result;
    } catch (error) {
      throw new RelevanceUnavailableError(error);
    }
  };

  const evaluate = async (monitor: Monitor, url: string, diff: BlockDiff): Promise<RelevanceOutcome> => {
    const matched = filterDiffByMatcher(diff, compileGoalMatcher(monitor.goalSpec));
    if (isEmptyDiff(matched)) return irrelevant("lexical");
    stats.increment("lexical_pass");

    const cacheKey = sha256Hex(`${monitor.goalHash}|${diffSignature(matched)}`);
    const cached = await cache.get(cacheKey);
    if (cached) {
      stats.increment("cache_hits");
      return { stage: "cache", verdict: cached, matchedDiff: matched, costMicroUsd: 0 };
    }

    if (!workerConfig.llm.enabled) {
      return { stage: "fallback", verdict: fallbackVerdict(matched), matchedDiff: matched, costMicroUsd: 0 };
    }

    stats.increment("judge_calls");
    const first = await runJudge(monitor, url, matched, workerConfig.llm.judgeModel, "low");
    let verdict = first.verdict;
    let cost = first.usage.costMicroUsd;
    let stage: RelevanceOutcome["stage"] = "judge";

    if (!verdict || verdict.confidence < workerConfig.llm.escalationThreshold) {
      stats.increment("escalations");
      const second = await runJudge(monitor, url, matched, workerConfig.llm.escalationModel, "medium");
      cost += second.usage.costMicroUsd;
      if (second.verdict) {
        verdict = second.verdict;
        stage = "escalation";
      }
    }

    if (!verdict) {
      logger.warn({ monitorId: monitor.id }, "judges declined, alerting conservatively");
      return { stage: "fallback", verdict: fallbackVerdict(matched), matchedDiff: matched, costMicroUsd: cost };
    }

    await cache.put(cacheKey, verdict);
    return { stage, verdict, matchedDiff: matched, costMicroUsd: cost };
  };

  return { evaluate };
};
