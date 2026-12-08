import type { ChangeEventView, CreatedMonitorView, CursorPage, MonitorView, StatsView } from "@diffwise/types";

export interface CreateMonitorInput {
  url: string;
  goal: string;
  webhookUrl?: string;
  maxIntervalSec?: number;
}

export interface DiffwiseBackend {
  createMonitor(input: CreateMonitorInput): Promise<CreatedMonitorView>;
  listMonitors(limit?: number, cursor?: string): Promise<CursorPage<MonitorView>>;
  setMonitorStatus(id: string, status: "active" | "paused"): Promise<MonitorView>;
  deleteMonitor(id: string): Promise<{ id: string; deleted: boolean }>;
  listMonitorEvents(id: string, limit?: number, cursor?: string): Promise<CursorPage<ChangeEventView>>;
  listEventsSince(after?: string, limit?: number): Promise<CursorPage<ChangeEventView>>;
  getFunnel(days?: number): Promise<StatsView>;
}
