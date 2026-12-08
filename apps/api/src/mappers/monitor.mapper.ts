import type { CreatedMonitorView, MonitorView } from "@tripwire/types";
import type { Monitor } from "postgres-lib";

export interface MonitorActivity {
  eventCount: number;
  lastEventAt: Date | null;
}

const NO_ACTIVITY: MonitorActivity = { eventCount: 0, lastEventAt: null };

const iso = (value: Date | null | undefined): string | null => (value ? new Date(value).toISOString() : null);

export const toMonitorView = (monitor: Monitor, activity: MonitorActivity = NO_ACTIVITY): MonitorView => ({
  id: monitor.id,
  url: monitor.page?.url ?? "",
  goal: monitor.goal,
  mode: monitor.goalSpec.mode,
  spec: { keywords: monitor.goalSpec.keywords, patterns: monitor.goalSpec.patterns, sections: monitor.goalSpec.sections },
  eventCount: activity.eventCount,
  lastEventAt: iso(activity.lastEventAt),
  meanChangeIntervalSec: monitor.page?.changeRate ? Math.round(1 / monitor.page.changeRate) : null,
  lastError: monitor.page?.lastError ?? null,
  status: monitor.status,
  webhookUrl: monitor.webhookUrl,
  maxIntervalSec: monitor.maxIntervalSec,
  createdAt: monitor.createdAt.toISOString(),
  updatedAt: monitor.updatedAt.toISOString(),
  lastCheckedAt: iso(monitor.page?.lastCheckedAt),
  nextCheckAt: monitor.status === "active" ? iso(monitor.page?.nextCheckAt) : null,
});

export const toCreatedMonitorView = (monitor: Monitor, webhookSecret: string): CreatedMonitorView => ({
  ...toMonitorView(monitor, NO_ACTIVITY),
  webhookSecret,
});
