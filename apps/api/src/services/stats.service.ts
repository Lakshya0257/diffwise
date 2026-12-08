import type { StatsView } from "@tripwire/types";
import { statsWindowStart, toStatsView } from "engine";
import { FunnelStat, pgService } from "postgres-lib";

export const statsService = () => {
  const getRepository = () => pgService.createServiceLib(FunnelStat);

  const getFunnel = async (accountId: string, days: number): Promise<StatsView> => {
    const rows = await getRepository().query<{ day: string; metric: string; total: string }>(
      `with owned as (
         select id::text as monitor_id, "pageId"::text as page_id, "createdAt" from monitors where "accountId" = $1
       ), owned_pages as (
         select page_id, min("createdAt")::date as since from owned group by page_id
       )
       select to_char(s.day, 'YYYY-MM-DD') as day, s.metric, sum(s.value)::text as total
       from funnel_stats s
       left join owned_pages p on s."monitorId" = '' and p.page_id = s."pageId" and s.day >= p.since
       left join owned m on s."monitorId" <> '' and m.monitor_id = s."monitorId"
       where s.day >= $2::date and (p.page_id is not null or m.monitor_id is not null)
       group by s.day, s.metric`,
      [accountId, statsWindowStart(days)],
    );
    return toStatsView(days, rows.map((row) => ({ day: row.day, metric: row.metric, total: Number(row.total) })));
  };

  return { getFunnel };
};
