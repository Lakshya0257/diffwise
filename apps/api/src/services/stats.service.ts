import type { StatsView } from "@tripwire/types";
import { toStatsView } from "engine";
import { FunnelStat, pgService } from "postgres-lib";

export const statsService = () => {
  const getRepository = () => pgService.createServiceLib(FunnelStat);

  const getFunnel = async (days: number): Promise<StatsView> => {
    const rows = await getRepository().query<{ metric: string; total: string }>(
      `select metric, sum(value)::text as total from funnel_stats
       where day > current_date - make_interval(days => $1) group by metric`,
      [days],
    );
    return toStatsView(days, rows.map((row) => ({ metric: row.metric, total: Number(row.total) })));
  };

  return { getFunnel };
};
