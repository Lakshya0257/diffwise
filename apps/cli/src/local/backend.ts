import type { ChangeEventView, CreatedMonitorView, CursorPage, MonitorView, StatsView } from "@tripwire/types";
import { compileGoal } from "ai-caller";
import { assertPublicHost, normalizeUrl } from "crawler-lib";
import { statsWindowStart, toStatsView } from "engine";
import type { CreateMonitorInput, TripwireBackend } from "mcp-tools";
import { randomToken, sha256Hex } from "utils";
import type { CliSettings } from "@/config";
import { type LocalMonitor, type SqliteStore, toEventView } from "@/store/sqlite.store";

export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}

const MAX_SEQ = Number.MAX_SAFE_INTEGER;

export const toMonitorView = (monitor: LocalMonitor): MonitorView => ({
  id: monitor.id,
  url: monitor.url,
  goal: monitor.goal,
  mode: monitor.goalSpec.mode,
  spec: { keywords: monitor.goalSpec.keywords, patterns: monitor.goalSpec.patterns, sections: monitor.goalSpec.sections },
  eventCount: monitor.eventCount,
  lastEventAt: monitor.lastEventAt?.toISOString() ?? null,
  meanChangeIntervalSec: monitor.changeRate ? Math.round(1 / monitor.changeRate) : null,
  lastError: monitor.lastError,
  status: monitor.status,
  webhookUrl: monitor.webhookUrl,
  maxIntervalSec: monitor.maxIntervalSec,
  createdAt: monitor.createdAt.toISOString(),
  updatedAt: monitor.updatedAt.toISOString(),
  lastCheckedAt: monitor.lastCheckedAt?.toISOString() ?? null,
  nextCheckAt: monitor.status === "active" ? (monitor.nextCheckAt?.toISOString() ?? null) : null,
});

const parseSeq = (cursor: string | undefined, fallback: number): number => {
  if (!cursor) return fallback;
  const value = Number(cursor);
  if (!Number.isInteger(value) || value < 0) throw new UserError("cursor is not valid");
  return value;
};

export class LocalBackend implements TripwireBackend {
  constructor(
    private readonly store: SqliteStore,
    private readonly settings: CliSettings,
  ) {}

  async createMonitor(input: CreateMonitorInput): Promise<CreatedMonitorView> {
    const goal = input.goal.trim();
    if (goal.length < 3) throw new UserError("goal must be at least 3 characters");
    const url = await this.resolveUrl(input.url, "url");
    const webhookUrl = input.webhookUrl ? (await this.resolveUrl(input.webhookUrl, "webhook")).toString() : null;
    const existing = this.store.findMonitorByUrlAndGoal(url.toString(), goal);
    if (existing) return { ...toMonitorView(existing), webhookSecret: existing.webhookSecret };

    const compiled = await compileGoal(goal, url.toString(), this.settings.compilerModel, this.settings.llmEnabled).catch(() =>
      compileGoal(goal, url.toString(), this.settings.compilerModel, false),
    );
    const monitor = this.store.createMonitor({
      url: url.toString(),
      host: url.hostname,
      goal,
      goalSpec: compiled.spec,
      goalHash: sha256Hex(JSON.stringify({ goal, spec: compiled.spec })),
      webhookUrl,
      webhookSecret: `whsec_${randomToken(24)}`,
      maxIntervalSec: input.maxIntervalSec ? Math.max(input.maxIntervalSec, this.settings.minIntervalSec) : null,
    });
    return { ...toMonitorView(monitor), webhookSecret: monitor.webhookSecret };
  }

  async listMonitors(): Promise<CursorPage<MonitorView>> {
    return { items: this.store.listMonitors().map(toMonitorView), nextCursor: null };
  }

  async setMonitorStatus(id: string, status: "active" | "paused"): Promise<MonitorView> {
    const monitor = this.resolveMonitor(id);
    const updated = this.store.setMonitorStatus(monitor.id, status);
    if (!updated) throw new UserError(`Monitor ${id} not found`);
    return toMonitorView(updated);
  }

  async deleteMonitor(id: string): Promise<{ id: string; deleted: boolean }> {
    const monitor = this.resolveMonitor(id);
    this.store.setMonitorStatus(monitor.id, "deleted");
    return { id: monitor.id, deleted: true };
  }

  async listMonitorEvents(id: string, limit = 25, cursor?: string): Promise<CursorPage<ChangeEventView>> {
    const monitor = this.resolveMonitor(id);
    const events = this.store.listEventsBefore(parseSeq(cursor, MAX_SEQ), limit + 1, monitor.id);
    const items = events.slice(0, limit);
    const last = items[items.length - 1];
    return { items: items.map(toEventView), nextCursor: events.length > limit && last ? String(last.seq) : null };
  }

  async listEventsSince(after?: string, limit = 100): Promise<CursorPage<ChangeEventView>> {
    const afterSeq = parseSeq(after, 0);
    const events = this.store.listEventsAfter(afterSeq, limit);
    const last = events[events.length - 1];
    return { items: events.map(toEventView), nextCursor: String(last ? last.seq : afterSeq) };
  }

  async getFunnel(days = 7): Promise<StatsView> {
    return toStatsView(days, this.store.statRows(statsWindowStart(days)));
  }

  resolveMonitor(idOrPrefix: string): LocalMonitor {
    const monitor = this.store.getMonitor(idOrPrefix) ?? this.store.findMonitor(idOrPrefix);
    if (!monitor) throw new UserError(`No monitor matches "${idOrPrefix}". Run "tripwire list" to see ids.`);
    return monitor;
  }

  private async resolveUrl(raw: string, field: string): Promise<URL> {
    try {
      const url = normalizeUrl(raw);
      await assertPublicHost(url.hostname, this.settings.allowPrivateNetworks);
      return url;
    } catch (error) {
      throw new UserError(`${field}: ${error instanceof Error ? error.message : "invalid"}`);
    }
  }
}
