import type { FunnelMetric, FunnelSnapshot, StatsView } from "@tripwire/types";
import { FunnelStat, pgService } from "postgres-lib";

const METRICS: FunnelMetric[] = [
  "checks", "robots_blocked", "fetch_failed", "not_modified", "baselined", "unchanged", "noise_only", "changed",
  "matched_changes", "judged_changes", "alerted_changes", "lexical_pass", "cache_hits", "judge_calls", "escalations", "alerts", "webhooks_delivered", "webhooks_failed",
  "llm_cost_microusd",
];

export const statsService = () => {
  const getRepository = () => pgService.createServiceLib(FunnelStat);

  const getFunnel = async (days: number): Promise<StatsView> => {
    const rows = await getRepository().query<{ metric: string; total: string }>(
      `select metric, sum(value)::text as total from funnel_stats
       where day > current_date - make_interval(days => $1) group by metric`,
      [days],
    );
    const funnel = Object.fromEntries(METRICS.map((metric) => [metric, 0])) as FunnelSnapshot;
    for (const row of rows) {
      if ((METRICS as string[]).includes(row.metric)) funnel[row.metric as FunnelMetric] = Number(row.total);
    }
    const llmCalls = funnel.judge_calls + funnel.escalations;
    return {
      days,
      funnel,
      llmCostUsd: funnel.llm_cost_microusd / 1_000_000,
      llmCallRate: funnel.checks > 0 ? llmCalls / funnel.checks : 0,
    };
  };

  return { getFunnel };
};
