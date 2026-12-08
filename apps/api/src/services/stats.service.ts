import type { StatsView } from "@tripwire/types";
import { statsWindowStart, toStatsView } from "engine";
import { FunnelStat, pgService } from "postgres-lib";

export const statsService = () => {
  const getRepository = () => pgService.createServiceLib(FunnelStat);

  const getFunnel = async (days: number): Promise<StatsView> => {
    const rows = await getRepository().query<{ day: string; metric: string; total: string }>(
      `select to_char(day, 'YYYY-MM-DD') as day, metric, sum(value)::text as total from funnel_stats
       where day >= $1::date group by day, metric`,
      [statsWindowStart(days)],
    );
    return toStatsView(days, rows.map((row) => ({ day: row.day, metric: row.metric, total: Number(row.total) })));
  };

  return { getFunnel };
};
