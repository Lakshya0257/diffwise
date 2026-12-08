import type { MonitorView, StatsView } from "@tripwire/types";
import { useCallback, useState } from "react";
import type { TripwireClient } from "@/api/client";
import { useEventStream } from "./useEventStream";
import { usePolling } from "./usePolling";

export const RANGE_OPTIONS = [7, 30, 90] as const;
export type RangeDays = (typeof RANGE_OPTIONS)[number];

export const useDashboardData = (client: TripwireClient) => {
  const [monitors, setMonitors] = useState<MonitorView[]>([]);
  const [monitorsLoaded, setMonitorsLoaded] = useState(false);
  const [stats, setStats] = useState<StatsView | null>(null);
  const [days, setDays] = useState<RangeDays>(7);
  const [error, setError] = useState<string | null>(null);
  const stream = useEventStream(client);

  const loadMonitors = useCallback(async () => {
    try {
      const page = await client.listMonitors();
      setMonitors(page.items);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to load monitors");
    } finally {
      setMonitorsLoaded(true);
    }
  }, [client]);

  const loadStats = useCallback(async () => {
    try {
      setStats(await client.funnel(days));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to load stats");
    }
  }, [client, days]);

  usePolling(loadMonitors, 5000, [client]);
  usePolling(loadStats, 3000, [client, days]);

  const upsertMonitor = useCallback((monitor: MonitorView) => {
    setMonitors((current) => {
      const exists = current.some((item) => item.id === monitor.id);
      return exists ? current.map((item) => (item.id === monitor.id ? monitor : item)) : [monitor, ...current];
    });
  }, []);

  const dropMonitor = useCallback((id: string) => {
    setMonitors((current) => current.filter((item) => item.id !== id));
  }, []);

  return {
    monitors,
    monitorsLoaded,
    stats,
    days,
    setDays,
    events: stream.events,
    freshIds: stream.freshIds,
    error: error ?? stream.error,
    upsertMonitor,
    dropMonitor,
    reloadMonitors: loadMonitors,
  };
};

export type DashboardData = ReturnType<typeof useDashboardData>;
