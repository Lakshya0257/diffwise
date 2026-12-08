import { useMemo, useState } from "react";
import { type Connection, createClient } from "@/api/client";
import { ConnectScreen } from "@/components/ConnectScreen";
import { ChangesPage } from "@/components/events/ChangesPage";
import { CreateMonitorDialog } from "@/components/monitors/CreateMonitorDialog";
import { MonitorsPage } from "@/components/monitors/MonitorsPage";
import { OverviewPage } from "@/components/overview/OverviewPage";
import { Shell } from "@/components/Shell";
import { useConnection } from "@/hooks/useConnection";
import { useDashboardData } from "@/hooks/useDashboardData";
import { useHotkey } from "@/hooks/useHotkey";
import { useRoute } from "@/hooks/useRoute";
import { useTheme } from "@/hooks/useTheme";

interface DashboardProps {
  connection: Connection;
  onDisconnect: () => void;
}

const Dashboard = ({ connection, onDisconnect }: DashboardProps) => {
  const client = useMemo(() => createClient(connection), [connection]);
  const data = useDashboardData(client);
  const { route, navigate } = useRoute();
  const { theme, toggle } = useTheme();
  const [creating, setCreating] = useState(false);

  useHotkey("n", (event) => {
    event.preventDefault();
    setCreating(true);
  }, !creating);

  const openCreate = () => setCreating(true);

  return (
    <Shell
      route={route}
      host={connection.baseUrl || window.location.host}
      theme={theme}
      monitorCount={data.monitors.length}
      changeCount={data.events.length}
      onToggleTheme={toggle}
      onDisconnect={onDisconnect}
    >
      {data.error && (
        <div className="banner" role="alert">
          {data.error}
        </div>
      )}
      {route.page === "overview" && <OverviewPage data={data} onNewMonitor={openCreate} />}
      {route.page === "monitors" && (
        <MonitorsPage client={client} data={data} selectedId={route.monitorId} navigate={navigate} onNewMonitor={openCreate} />
      )}
      {route.page === "changes" && <ChangesPage data={data} />}
      <CreateMonitorDialog
        client={client}
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(monitor) => {
          data.upsertMonitor(monitor);
          void data.reloadMonitors();
        }}
      />
    </Shell>
  );
};

export const App = () => {
  const { connection, connect, disconnect } = useConnection();
  useTheme();
  return connection ? <Dashboard connection={connection} onDisconnect={disconnect} /> : <ConnectScreen onConnect={connect} />;
};
