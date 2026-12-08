import type { FunnelMetric, Verdict } from "@diffwise/types";
import { randomUUID } from "node:crypto";
import type { EngineStore, EventRecord, MonitorRecord, NewEvent, PageState, PageUpdate, StatEntry } from "../src";

export class MemoryStore implements EngineStore {
  readonly pages = new Map<string, PageState & PageUpdate>();
  readonly monitors = new Map<string, MonitorRecord & { pageId: string }>();
  readonly events: EventRecord[] = [];
  readonly verdicts = new Map<string, Verdict>();
  readonly stats = new Map<FunnelMetric, number>();
  readonly scoped: StatEntry[] = [];

  addPage(url: string): PageState {
    const page: PageState = {
      id: randomUUID(),
      url,
      host: new URL(url).host,
      maxIntervalSec: null,
      etag: null,
      lastModified: null,
      fingerprint: null,
      blocks: null,
      noise: {},
      observations: [],
      consecutiveFailures: 0,
      lastCheckedAt: null,
    };
    this.pages.set(page.id, page);
    return page;
  }

  addMonitor(pageId: string, monitor: MonitorRecord): void {
    this.monitors.set(monitor.id, { ...monitor, pageId });
  }

  page(id: string): PageState & PageUpdate {
    const page = this.pages.get(id);
    if (!page) throw new Error("missing page");
    return structuredClone(page);
  }

  async claimDuePages(): Promise<PageState[]> {
    return [];
  }

  async updatePage(id: string, update: PageUpdate): Promise<void> {
    const page = this.pages.get(id);
    if (page) this.pages.set(id, { ...page, ...structuredClone(update) });
  }

  async activeMonitorsForPage(pageId: string): Promise<MonitorRecord[]> {
    return [...this.monitors.values()].filter((monitor) => monitor.pageId === pageId);
  }

  async getVerdict(key: string): Promise<Verdict | null> {
    return this.verdicts.get(key) ?? null;
  }

  async putVerdict(key: string, verdict: Verdict): Promise<void> {
    this.verdicts.set(key, verdict);
  }

  async pruneVerdicts(): Promise<void> {}

  async recordEvent(input: NewEvent): Promise<EventRecord> {
    const event: EventRecord = {
      id: randomUUID(),
      monitorId: input.monitor.id,
      pageId: input.page.id,
      url: input.page.url,
      summary: input.summary,
      importance: input.importance,
      confidence: input.confidence,
      stage: input.stage,
      changes: input.changes,
      detectedAt: new Date(),
    };
    this.events.push(event);
    return event;
  }

  async incrementStats(entries: StatEntry[]): Promise<void> {
    for (const entry of entries) {
      this.scoped.push(entry);
      this.stats.set(entry.metric, (this.stats.get(entry.metric) ?? 0) + entry.value);
    }
  }
}
