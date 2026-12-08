import type { FunnelMetric, FunnelSnapshot, StatsView } from "@tripwire/types";
import type { EngineStore } from "./types";

export const FUNNEL_METRICS: FunnelMetric[] = [
  "checks", "robots_blocked", "fetch_failed", "not_modified", "baselined", "unchanged", "noise_only", "changed",
  "matched_changes", "judged_changes", "alerted_changes", "lexical_pass", "cache_hits", "judge_calls", "escalations",
  "alerts", "webhooks_delivered", "webhooks_failed", "llm_cost_microusd",
];

export const toStatsView = (days: number, rows: ReadonlyArray<{ metric: string; total: number }>): StatsView => {
  const funnel = Object.fromEntries(FUNNEL_METRICS.map((metric) => [metric, 0])) as FunnelSnapshot;
  for (const row of rows) {
    if ((FUNNEL_METRICS as string[]).includes(row.metric)) funnel[row.metric as FunnelMetric] = Number(row.total);
  }
  const llmCalls = funnel.judge_calls + funnel.escalations;
  return {
    days,
    funnel,
    llmCostUsd: funnel.llm_cost_microusd / 1_000_000,
    llmCallRate: funnel.checks > 0 ? llmCalls / funnel.checks : 0,
  };
};

export class FunnelRecorder {
  private readonly pending = new Map<FunnelMetric, number>();

  constructor(private readonly store: Pick<EngineStore, "incrementStats">) {}

  increment(metric: FunnelMetric, by = 1): void {
    if (by <= 0) return;
    this.pending.set(metric, (this.pending.get(metric) ?? 0) + by);
  }

  async flush(): Promise<void> {
    if (this.pending.size === 0) return;
    const entries = [...this.pending.entries()];
    this.pending.clear();
    try {
      await this.store.incrementStats(entries);
    } catch (error) {
      for (const [metric, value] of entries) this.increment(metric, value);
      throw error;
    }
  }
}
