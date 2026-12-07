import { rowsOf } from "postgres-lib";
import type { EntityManager } from "typeorm";

export const pageService = () => {
  const attachMonitor = async (manager: EntityManager, url: string, host: string): Promise<string> => {
    const result = await manager.query(
      `insert into pages (url, host, "monitorCount") values ($1, $2, 1)
       on conflict (url) do update set
         "monitorCount" = pages."monitorCount" + 1,
         "nextCheckAt" = case when pages."monitorCount" = 0 then now() else pages."nextCheckAt" end,
         status = 'active',
         "consecutiveFailures" = case when pages.status = 'failed' then 0 else pages."consecutiveFailures" end,
         "updatedAt" = now()
       returning id`,
      [url, host],
    );
    const [row] = rowsOf<{ id: string }>(result);
    if (!row) throw new Error("Failed to attach monitor to page");
    return row.id;
  };

  const adjustActiveMonitors = async (manager: EntityManager, pageId: string, delta: number): Promise<void> => {
    if (delta === 0) return;
    await manager.query(
      `update pages set
         "nextCheckAt" = case when "monitorCount" = 0 and $2 > 0 then now() else "nextCheckAt" end,
         "monitorCount" = greatest(0, "monitorCount" + $2),
         "updatedAt" = now()
       where id = $1`,
      [pageId, delta],
    );
  };

  const refreshMaxInterval = async (manager: EntityManager, pageId: string): Promise<void> => {
    await manager.query(
      `update pages set "maxIntervalSec" = (
         select min("maxIntervalSec") from monitors where "pageId" = $1 and status = 'active'
       ) where id = $1`,
      [pageId],
    );
  };

  return { attachMonitor, adjustActiveMonitors, refreshMaxInterval };
};
