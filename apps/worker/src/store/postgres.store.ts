import type { Verdict } from "@tripwire/types";
import {
  type EngineStore,
  type EventRecord,
  type MonitorRecord,
  type NewEvent,
  type PageState,
  type PageUpdate,
  type StatEntry,
  toWebhookPayload,
} from "engine";
import { ChangeEvent, Delivery, FunnelStat, Monitor, Page, pgService, rowsOf, VerdictCache } from "postgres-lib";
import type { QueryDeepPartialEntity } from "typeorm/query-builder/QueryPartialEntity";
import dataSource from "@/config/database";

const toEventRecord = (event: ChangeEvent): EventRecord => ({
  id: event.id,
  monitorId: event.monitorId,
  pageId: event.pageId,
  url: event.url,
  summary: event.summary,
  importance: event.importance,
  confidence: event.confidence,
  stage: event.stage,
  changes: event.changes,
  detectedAt: event.detectedAt,
});

export const createPostgresStore = (): EngineStore => {
  const pages = () => pgService.createServiceLib(Page);
  const monitors = () => pgService.createServiceLib(Monitor);
  const verdicts = () => pgService.createServiceLib(VerdictCache);
  const stats = () => pgService.createServiceLib(FunnelStat);

  return {
    async claimDuePages(limit: number, leaseSec: number): Promise<PageState[]> {
      const result = await pages().query(
        `with due as (
           select id from pages
           where status = 'active' and "monitorCount" > 0 and "nextCheckAt" <= now()
             and ("leaseUntil" is null or "leaseUntil" < now())
           order by "nextCheckAt"
           limit $1
           for update skip locked
         ), claimed as (
           update pages set "leaseUntil" = now() + make_interval(secs => $2)
           from due where pages.id = due.id
           returning pages.*
         )
         select * from claimed`,
        [limit, leaseSec],
      );
      return rowsOf<Page>(result);
    },

    async updatePage(id: string, update: PageUpdate): Promise<void> {
      await pages().update(id, { ...update, leaseUntil: null } as QueryDeepPartialEntity<Page>);
    },

    async activeMonitorsForPage(pageId: string): Promise<MonitorRecord[]> {
      return monitors().find({ where: { pageId, status: "active" } });
    },

    async getVerdict(key: string): Promise<Verdict | null> {
      return (await verdicts().findOne({ where: { key } }))?.verdict ?? null;
    },

    async putVerdict(key: string, verdict: Verdict): Promise<void> {
      await verdicts().upsert({ key, verdict }, { conflictPaths: ["key"], skipUpdateIfNoValuesChanged: true });
    },

    async pruneVerdicts(olderThanDays: number): Promise<void> {
      await verdicts().query(`delete from verdict_cache where "createdAt" < now() - make_interval(days => $1)`, [olderThanDays]);
    },

    async recordEvent(input: NewEvent): Promise<EventRecord> {
      const monitor = input.monitor as Monitor;
      return dataSource.transaction(async (manager) => {
        const events = manager.getRepository(ChangeEvent);
        const saved = await events.save(
          events.create({
            monitorId: monitor.id,
            accountId: monitor.accountId,
            pageId: input.page.id,
            url: input.page.url,
            summary: input.summary,
            importance: input.importance,
            confidence: input.confidence,
            stage: input.stage,
            changes: input.changes,
          }),
        );
        const record = toEventRecord(saved);
        if (monitor.webhookUrl) {
          const deliveries = manager.getRepository(Delivery);
          await deliveries.save(
            deliveries.create({
              eventId: saved.id,
              monitorId: monitor.id,
              url: monitor.webhookUrl,
              payload: toWebhookPayload(record, monitor),
            }),
          );
        }
        return record;
      });
    },

    async incrementStats(entries: StatEntry[]): Promise<void> {
      if (entries.length === 0) return;
      const values = entries
        .map((_, index) => `(current_date, $${index * 4 + 1}, $${index * 4 + 2}, $${index * 4 + 3}, $${index * 4 + 4})`)
        .join(", ");
      await stats().query(
        `insert into funnel_stats (day, metric, "pageId", "monitorId", value) values ${values}
         on conflict (day, metric, "pageId", "monitorId") do update set value = funnel_stats.value + excluded.value`,
        entries.flatMap((entry) => [entry.metric, entry.pageId ?? "", entry.monitorId ?? "", entry.value]),
      );
    },
  };
};
