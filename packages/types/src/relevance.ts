import type { BlockDiff } from "./blocks";

export type GoalMode = "any" | "targeted";

export interface GoalSpec {
  mode: GoalMode;
  keywords: string[];
  patterns: string[];
  sections: string[];
  rubric: string;
}

export type Importance = "low" | "medium" | "high";

export interface Verdict {
  relevant: boolean;
  confidence: number;
  importance: Importance;
  summary: string;
}

export type RelevanceStage = "lexical" | "cache" | "judge" | "escalation" | "fallback";

export interface RelevanceOutcome {
  stage: RelevanceStage;
  verdict: Verdict;
  matchedDiff: BlockDiff;
  costMicroUsd: number;
}

export interface LlmUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicroUsd: number;
}
