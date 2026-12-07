import type { CreatedMonitorView, MonitorView } from "@tripwire/types";
import type { Monitor } from "postgres-lib";

const iso = (value: Date | null | undefined): string | null => (value ? new Date(value).toISOString() : null);

export const toMonitorView = (monitor: Monitor): MonitorView => ({
  id: monitor.id,
  url: monitor.page?.url ?? "",
  goal: monitor.goal,
  mode: monitor.goalSpec.mode,
  status: monitor.status,
  webhookUrl: monitor.webhookUrl,
  maxIntervalSec: monitor.maxIntervalSec,
  createdAt: monitor.createdAt.toISOString(),
  updatedAt: monitor.updatedAt.toISOString(),
  lastCheckedAt: iso(monitor.page?.lastCheckedAt),
  nextCheckAt: monitor.status === "active" ? iso(monitor.page?.nextCheckAt) : null,
});

export const toCreatedMonitorView = (monitor: Monitor, webhookSecret: string): CreatedMonitorView => ({
  ...toMonitorView(monitor),
  webhookSecret,
});
