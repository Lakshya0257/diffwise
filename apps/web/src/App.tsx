import type { MonitorView, StatsView } from "@tripwire/types";
import { useCallback, useMemo, useState } from "react";
import { type Connection, createClient } from "@/api/client";
import { ConnectPanel, Logo } from "@/components/ConnectPanel";
import { CreateMonitorDialog } from "@/components/CreateMonitorDialog";
import { EventFeed } from "@/components/EventFeed";
import { Funnel } from "@/components/Funnel";
import { MonitorList } from "@/components/MonitorList";
import { useConnection } from "@/hooks/useConnection";
import { useEventStream } from "@/hooks/useEventStream";
import { usePolling } from "@/hooks/usePolling";

const Dashboard = ({ connection, onDisconnect }: { connection: Connection; onDisconnect: () => void }) => {
  const client = useMemo(() => createClient(connection), [connection]);
  const [monitors, setMonitors] = useState<MonitorView[]>([]);
  const [monitorsLoaded, setMonitorsLoaded] = useState(false);
  const [stats, setStats] = useState<StatsView | null>(null);
  const [days, setDays] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const stream = useEventStream(client);

  const loadMonitors = useCallback(async () => {
    try {
      const page = await client.listMonitors();
      setMonitors(page.items);
      setNotice(null);
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Failed to load monitors");
    } finally {
      setMonitorsLoaded(true);
    }
  }, [client]);

  const loadStats = useCallback(async () => {
    try {
      setStats(await client.funnel(days));
    } catch {
      setStats((current) => current);
    }
  }, [client, days]);

  usePolling(loadMonitors, 5000, [client]);
  usePolling(loadStats, 2000, [client, days]);

  const toggle = async (monitor: MonitorView) => {
    try {
      const updated = await client.setStatus(monitor.id, monitor.status === "active" ? "paused" : "active");
      setMonitors((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Update failed");
    }
  };

  const remove = async (monitor: MonitorView) => {
    if (!window.confirm(`Delete the monitor for ${monitor.url}? Its past events are kept.`)) return;
    try {
      await client.deleteMonitor(monitor.id);
      setMonitors((current) => current.filter((item) => item.id !== monitor.id));
      if (selectedId === monitor.id) setSelectedId(null);
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Delete failed");
    }
  };

  const selected = monitors.find((monitor) => monitor.id === selectedId) ?? null;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <Logo />
          <span>Tripwire</span>
        </div>
        <div className="topbar-right">
          <span className="connection">
            <span className="dot active" aria-hidden="true" />
            {connection.baseUrl || window.location.host}
          </span>
          <button className="button ghost small" onClick={onDisconnect}>
            Disconnect
          </button>
        </div>
      </header>

      {notice && <div className="banner">{notice}</div>}

      <main className="layout">
        <Funnel stats={stats} days={days} onDaysChange={setDays} />
        <div className="columns">
          <MonitorList
            monitors={monitors}
            selectedId={selectedId}
            loading={!monitorsLoaded}
            onSelect={setSelectedId}
            onToggle={toggle}
            onDelete={remove}
            onCreate={() => setCreating(true)}
          />
          <EventFeed
            events={stream.events}
            freshIds={stream.freshIds}
            monitors={monitors}
            selected={selected}
            error={stream.error}
            onClearSelection={() => setSelectedId(null)}
          />
        </div>
      </main>

      <CreateMonitorDialog
        client={client}
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(monitor) => setMonitors((current) => [monitor, ...current.filter((item) => item.id !== monitor.id)])}
      />
    </div>
  );
};

export const App = () => {
  const { connection, connect, disconnect } = useConnection();
  return connection ? <Dashboard connection={connection} onDisconnect={disconnect} /> : <ConnectPanel onConnect={connect} />;
};
