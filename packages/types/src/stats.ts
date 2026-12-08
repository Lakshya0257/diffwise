export type FunnelMetric =
  | "checks"
  | "robots_blocked"
  | "fetch_failed"
  | "not_modified"
  | "baselined"
  | "unchanged"
  | "noise_only"
  | "changed"
  | "matched_changes"
  | "judged_changes"
  | "alerted_changes"
  | "lexical_pass"
  | "cache_hits"
  | "judge_calls"
  | "escalations"
  | "alerts"
  | "webhooks_delivered"
  | "webhooks_failed"
  | "llm_cost_microusd";

export type FunnelSnapshot = Record<FunnelMetric, number>;
