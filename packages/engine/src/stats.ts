import type { DailyPoint, FunnelMetric, FunnelSnapshot, StatsView } from "@tripwire/types";
import type { EngineStore, StatEntry, StatScope } from "./types";

export const FUNNEL_METRICS: FunnelMetric[] = [
  "checks", "robots_blocked", "fetch_failed", "not_modified", "baselined", "unchanged", "noise_only", "changed",
  "matched_changes", "judged_changes", "alerted_changes", "lexical_pass", "cache_hits", "judge_calls", "escalations",
  "alerts", "webhooks_delivered", "webhooks_failed", "llm_cost_microusd",
];

export interface StatRow {
  day: string;
  metric: string;
  total: number;
}

const DAY_MS = 86_400_000;

export const statsWindowStart = (days: number, now = new Date()): string =>
  new Date(now.getTime() - (days - 1) * DAY_MS).toISOString().slice(0, 10);

const emptyPoint = (day: string): DailyPoint => ({ day, checks: 0, changes: 0, modelCalls: 0, alerts: 0 });

export const toStatsView = (days: number, rows: ReadonlyArray<StatRow>, now = new Date()): StatsView => {
  const funnel = Object.fromEntries(FUNNEL_METRICS.map((metric) => [metric, 0])) as FunnelSnapshot;
  const series = new Map<string, DailyPoint>();
  for (let offset = days - 1; offset >= 0; offset--) {
    const day = new Date(now.getTime() - offset * DAY_MS).toISOString().slice(0, 10);
    series.set(day, emptyPoint(day));
  }
  for (const row of rows) {
    if (!(FUNNEL_METRICS as string[]).includes(row.metric)) continue;
    const total = Number(row.total);
    funnel[row.metric as FunnelMetric] += total;
    const point = series.get(row.day);
    if (!point) continue;
    if (row.metric === "checks") point.checks += total;
    if (row.metric === "changed") point.changes += total;
    if (row.metric === "judge_calls" || row.metric === "escalations") point.modelCalls += total;
    if (row.metric === "alerts") point.alerts += total;
  }
  const llmCalls = funnel.judge_calls + funnel.escalations;
  return {
    days,
    funnel,
    series: [...series.values()],
    llmCostUsd: funnel.llm_cost_microusd / 1_000_000,
    llmCallRate: funnel.checks > 0 ? llmCalls / funnel.checks : 0,
  };
};

export const pageScope = (pageId: string): StatScope => ({ pageId, monitorId: null });

export const monitorScope = (pageId: string | null, monitorId: string): StatScope => ({ pageId, monitorId });

export class FunnelRecorder {
  private readonly pending = new Map<string, StatEntry>();

  constructor(private readonly store: Pick<EngineStore, "incrementStats">) {}

  increment(metric: FunnelMetric, scope: StatScope, by = 1): void {
    if (by <= 0) return;
    const key = `${scope.pageId ?? ""}|${scope.monitorId ?? ""}|${metric}`;
    const current = this.pending.get(key);
    if (current) current.value += by;
    else this.pending.set(key, { metric, value: by, pageId: scope.pageId, monitorId: scope.monitorId });
  }

  async flush(): Promise<void> {
    if (this.pending.size === 0) return;
    const entries = [...this.pending.values()];
    this.pending.clear();
    try {
      await this.store.incrementStats(entries);
    } catch (error) {
      for (const entry of entries) this.increment(entry.metric, entry, entry.value);
      throw error;
    }
  }
}
