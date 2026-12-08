import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync as Database, SQLInputValue } from "node:sqlite";
import type { ChangeEventView, FunnelMetric, GoalSpec, MonitorStatus, Verdict } from "@tripwire/types";
import type { EngineStore, EventRecord, MonitorRecord, NewEvent, PageState, PageUpdate } from "engine";
import { SCHEMA } from "./schema";

type Row = Record<string, SQLInputValue>;

const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");

export interface LocalMonitor extends MonitorRecord {
  pageId: string;
  url: string;
  webhookSecret: string;
  maxIntervalSec: number | null;
  status: MonitorStatus;
  createdAt: Date;
  updatedAt: Date;
  lastCheckedAt: Date | null;
  nextCheckAt: Date | null;
  lastError: string | null;
  eventCount: number;
  lastEventAt: Date | null;
  changeRate: number | null;
}

export interface NewLocalMonitor {
  url: string;
  host: string;
  goal: string;
  goalSpec: GoalSpec;
  goalHash: string;
  webhookUrl: string | null;
  webhookSecret: string;
  maxIntervalSec: number | null;
}

const json = <T>(value: SQLInputValue, fallback: T): T => (typeof value === "string" ? (JSON.parse(value) as T) : fallback);
const date = (value: SQLInputValue): Date | null => (typeof value === "number" ? new Date(value) : null);
const num = (value: SQLInputValue): number | null => (typeof value === "number" ? value : typeof value === "bigint" ? Number(value) : null);
const str = (value: SQLInputValue): string | null => (typeof value === "string" ? value : null);
const today = (): string => new Date().toISOString().slice(0, 10);

const toPage = (row: Row): PageState => ({
  id: String(row.id),
  url: String(row.url),
  host: String(row.host),
  maxIntervalSec: num(row.max_interval_sec),
  etag: str(row.etag),
  lastModified: str(row.last_modified),
  fingerprint: str(row.fingerprint),
  blocks: json(row.blocks, null),
  noise: json(row.noise, {}),
  observations: json(row.observations, []),
  consecutiveFailures: num(row.consecutive_failures) ?? 0,
  lastCheckedAt: date(row.last_checked_at),
});

const toMonitor = (row: Row): LocalMonitor => ({
  id: String(row.id),
  pageId: String(row.page_id),
  url: String(row.url),
  goal: String(row.goal),
  goalSpec: json(row.goal_spec, { mode: "any", keywords: [], patterns: [], sections: [], rubric: "" }),
  goalHash: String(row.goal_hash),
  webhookUrl: str(row.webhook_url),
  webhookSecret: String(row.webhook_secret),
  maxIntervalSec: num(row.max_interval_sec),
  status: String(row.status) as MonitorStatus,
  createdAt: date(row.created_at) ?? new Date(0),
  updatedAt: date(row.updated_at) ?? new Date(0),
  lastCheckedAt: date(row.last_checked_at),
  nextCheckAt: date(row.next_check_at),
  lastError: str(row.last_error),
  eventCount: num(row.event_count) ?? 0,
  lastEventAt: date(row.last_event_at),
  changeRate: num(row.change_rate),
});

const toEvent = (row: Row): EventRecord & { seq: number } => ({
  seq: num(row.seq) ?? 0,
  id: String(row.id),
  monitorId: String(row.monitor_id),
  pageId: String(row.page_id),
  url: String(row.url),
  summary: String(row.summary),
  importance: String(row.importance) as EventRecord["importance"],
  confidence: num(row.confidence) ?? 0,
  stage: String(row.stage) as EventRecord["stage"],
  changes: json(row.changes, { added: [], removed: [], modified: [] }),
  detectedAt: date(row.detected_at) ?? new Date(0),
});

export const toEventView = (event: EventRecord): ChangeEventView => ({
  id: event.id,
  monitorId: event.monitorId,
  url: event.url,
  summary: event.summary,
  importance: event.importance,
  confidence: event.confidence,
  stage: event.stage,
  changes: event.changes,
  detectedAt: event.detectedAt.toISOString(),
});

const PAGE_COLUMNS: Record<keyof PageUpdate, string> = {
  status: "status",
  nextCheckAt: "next_check_at",
  etag: "etag",
  lastModified: "last_modified",
  fingerprint: "fingerprint",
  blocks: "blocks",
  noise: "noise",
  observations: "observations",
  changeRate: "change_rate",
  consecutiveFailures: "consecutive_failures",
  lastCheckedAt: "last_checked_at",
  lastChangedAt: "last_changed_at",
  lastError: "last_error",
};

const encode = (value: unknown): SQLInputValue => {
  if (value === undefined || value === null) return null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "object") return JSON.stringify(value);
  return value as SQLInputValue;
};

const MONITOR_SELECT = `
  select m.*, p.url, p.last_checked_at, p.next_check_at, p.last_error, p.change_rate,
    (select count(*) from events e where e.monitor_id = m.id) as event_count,
    (select max(detected_at) from events e where e.monitor_id = m.id) as last_event_at
  from monitors m join pages p on p.id = m.page_id`;

export class SqliteStore implements EngineStore {
  private readonly db: Database;

  constructor(file: string) {
    if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec("pragma journal_mode = wal; pragma busy_timeout = 5000; pragma foreign_keys = on;");
    this.db.exec(SCHEMA);
  }

  close(): void {
    this.db.close();
  }

  private transaction<T>(work: () => T): T {
    this.db.exec("begin immediate");
    try {
      const result = work();
      this.db.exec("commit");
      return result;
    } catch (error) {
      this.db.exec("rollback");
      throw error;
    }
  }

  async claimDuePages(limit: number, leaseSec: number): Promise<PageState[]> {
    const now = Date.now();
    const rows = this.db
      .prepare(
        `update pages set lease_until = ?
         where id in (
           select id from pages
           where status = 'active' and monitor_count > 0 and next_check_at <= ?
             and (lease_until is null or lease_until < ?)
           order by next_check_at limit ?
         )
         returning *`,
      )
      .all(now + leaseSec * 1000, now, now, limit) as Row[];
    return rows.map(toPage);
  }

  async updatePage(id: string, update: PageUpdate): Promise<void> {
    const entries = Object.entries(update).filter(([, value]) => value !== undefined) as Array<[keyof PageUpdate, unknown]>;
    const assignments = entries.map(([key]) => `${PAGE_COLUMNS[key]} = ?`);
    this.db
      .prepare(`update pages set ${[...assignments, "lease_until = null"].join(", ")} where id = ?`)
      .run(...entries.map(([, value]) => encode(value)), id);
  }

  async activeMonitorsForPage(pageId: string): Promise<MonitorRecord[]> {
    const rows = this.db.prepare(`${MONITOR_SELECT} where m.page_id = ? and m.status = 'active'`).all(pageId) as Row[];
    return rows.map(toMonitor);
  }

  async getVerdict(key: string): Promise<Verdict | null> {
    const row = this.db.prepare("select verdict from verdicts where key = ?").get(key) as Row | undefined;
    return row ? json<Verdict | null>(row.verdict, null) : null;
  }

  async putVerdict(key: string, verdict: Verdict): Promise<void> {
    this.db
      .prepare("insert into verdicts (key, verdict, created_at) values (?, ?, ?) on conflict (key) do nothing")
      .run(key, JSON.stringify(verdict), Date.now());
  }

  async pruneVerdicts(olderThanDays: number): Promise<void> {
    this.db.prepare("delete from verdicts where created_at < ?").run(Date.now() - olderThanDays * 86_400_000);
  }

  async recordEvent(input: NewEvent): Promise<EventRecord> {
    const row = this.db
      .prepare(
        `insert into events (id, monitor_id, page_id, url, summary, importance, confidence, stage, changes, detected_at)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) returning *`,
      )
      .get(
        randomUUID(),
        input.monitor.id,
        input.page.id,
        input.page.url,
        input.summary,
        input.importance,
        input.confidence,
        input.stage,
        JSON.stringify(input.changes),
        Date.now(),
      ) as Row;
    return toEvent(row);
  }

  async incrementStats(entries: Array<[FunnelMetric, number]>): Promise<void> {
    const statement = this.db.prepare(
      "insert into stats (day, metric, value) values (?, ?, ?) on conflict (day, metric) do update set value = value + excluded.value",
    );
    const day = today();
    this.transaction(() => {
      for (const [metric, value] of entries) statement.run(day, metric, value);
    });
  }

  createMonitor(input: NewLocalMonitor): LocalMonitor {
    const now = Date.now();
    const id = this.transaction(() => {
      const page = this.db
        .prepare(
          `insert into pages (id, url, host, monitor_count, next_check_at, created_at) values (?, ?, ?, 1, ?, ?)
           on conflict (url) do update set
             next_check_at = case when monitor_count = 0 then excluded.next_check_at else next_check_at end,
             monitor_count = monitor_count + 1,
             status = 'active',
             consecutive_failures = case when status = 'failed' then 0 else consecutive_failures end
           returning id`,
        )
        .get(randomUUID(), input.url, input.host, now, now) as Row;
      const monitorId = randomUUID();
      this.db
        .prepare(
          `insert into monitors (id, page_id, goal, goal_spec, goal_hash, webhook_url, webhook_secret, max_interval_sec, status, created_at, updated_at)
           values (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .run(
          monitorId,
          String(page.id),
          input.goal,
          JSON.stringify(input.goalSpec),
          input.goalHash,
          input.webhookUrl,
          input.webhookSecret,
          input.maxIntervalSec,
          now,
          now,
        );
      this.refreshMaxInterval(String(page.id));
      return monitorId;
    });
    const created = this.getMonitor(id);
    if (!created) throw new Error("Created monitor could not be loaded");
    return created;
  }

  getMonitor(id: string): LocalMonitor | null {
    const row = this.db.prepare(`${MONITOR_SELECT} where m.id = ? and m.status <> 'deleted'`).get(id) as Row | undefined;
    return row ? toMonitor(row) : null;
  }

  findMonitor(idOrPrefix: string): LocalMonitor | null {
    const rows = this.db
      .prepare(`${MONITOR_SELECT} where m.id like ? and m.status <> 'deleted' limit 2`)
      .all(`${idOrPrefix}%`) as Row[];
    return rows.length === 1 && rows[0] ? toMonitor(rows[0]) : null;
  }

  findMonitorByUrlAndGoal(url: string, goal: string): LocalMonitor | null {
    const row = this.db
      .prepare(`${MONITOR_SELECT} where p.url = ? and m.goal = ? and m.status <> 'deleted'`)
      .get(url, goal) as Row | undefined;
    return row ? toMonitor(row) : null;
  }

  listMonitors(): LocalMonitor[] {
    const rows = this.db.prepare(`${MONITOR_SELECT} where m.status <> 'deleted' order by m.created_at desc`).all() as Row[];
    return rows.map(toMonitor);
  }

  setMonitorStatus(id: string, status: MonitorStatus): LocalMonitor | null {
    const monitor = this.getMonitor(id);
    if (!monitor) return null;
    if (monitor.status === status) return monitor;
    const delta = (status === "active" ? 1 : 0) - (monitor.status === "active" ? 1 : 0);
    this.transaction(() => {
      this.db.prepare("update monitors set status = ?, updated_at = ? where id = ?").run(status, Date.now(), id);
      if (delta !== 0) {
        this.db
          .prepare(
            `update pages set
               next_check_at = case when monitor_count = 0 and ? > 0 then ? else next_check_at end,
               monitor_count = max(0, monitor_count + ?)
             where id = ?`,
          )
          .run(delta, Date.now(), delta, monitor.pageId);
      }
      this.refreshMaxInterval(monitor.pageId);
    });
    return status === "deleted" ? monitor : this.getMonitor(id);
  }

  listEventsAfter(afterSeq: number, limit: number, monitorId?: string): Array<EventRecord & { seq: number }> {
    const rows = (
      monitorId
        ? this.db.prepare("select * from events where seq > ? and monitor_id = ? order by seq asc limit ?").all(afterSeq, monitorId, limit)
        : this.db.prepare("select * from events where seq > ? order by seq asc limit ?").all(afterSeq, limit)
    ) as Row[];
    return rows.map(toEvent);
  }

  listEventsBefore(beforeSeq: number, limit: number, monitorId?: string): Array<EventRecord & { seq: number }> {
    const rows = (
      monitorId
        ? this.db.prepare("select * from events where seq < ? and monitor_id = ? order by seq desc limit ?").all(beforeSeq, monitorId, limit)
        : this.db.prepare("select * from events where seq < ? order by seq desc limit ?").all(beforeSeq, limit)
    ) as Row[];
    return rows.map(toEvent);
  }

  latestEventSeq(): number {
    const row = this.db.prepare("select coalesce(max(seq), 0) as seq from events").get() as Row;
    return num(row.seq) ?? 0;
  }

  statRows(since: string): Array<{ day: string; metric: string; total: number }> {
    const rows = this.db.prepare("select day, metric, sum(value) as total from stats where day >= ? group by day, metric").all(since) as Row[];
    return rows.map((row) => ({ day: String(row.day), metric: String(row.metric), total: num(row.total) ?? 0 }));
  }

  private refreshMaxInterval(pageId: string): void {
    this.db
      .prepare(
        `update pages set max_interval_sec = (
           select min(max_interval_sec) from monitors where page_id = ? and status = 'active'
         ) where id = ?`,
      )
      .run(pageId, pageId);
  }
}
