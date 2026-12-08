import type { MonitorView } from "@diffwise/types";
import { useRef, useState } from "react";
import type { DiffwiseClient } from "@/api/client";
import type { DashboardData } from "@/hooks/useDashboardData";
import { useHotkey } from "@/hooks/useHotkey";
import type { Route } from "@/hooks/useRoute";
import { duration, integer, relativeTime, urlParts } from "@/lib/format";
import { PageHeader } from "../Shell";
import { Icon } from "../ui/Icon";
import { StatusText } from "../ui/Importance";
import { MonitorDrawer } from "./MonitorDrawer";

interface Props {
  client: DiffwiseClient;
  data: DashboardData;
  selectedId: string | null;
  navigate: (route: Route) => void;
  onNewMonitor: () => void;
}

const matches = (monitor: MonitorView, query: string): boolean => {
  if (!query) return true;
  const needle = query.toLowerCase();
  return monitor.url.toLowerCase().includes(needle) || monitor.goal.toLowerCase().includes(needle) || monitor.id.startsWith(needle);
};

export const MonitorsPage = ({ client, data, selectedId, navigate, onNewMonitor }: Props) => {
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const rows = data.monitors.filter((monitor) => matches(monitor, query.trim()));
  const selected = data.monitors.find((monitor) => monitor.id === selectedId) ?? null;

  useHotkey("/", (event) => {
    event.preventDefault();
    searchRef.current?.focus();
  });

  return (
    <>
      <PageHeader
        title="Monitors"
        description="Pages being watched and the goal each one is filtered against."
        actions={
          <button className="button button-primary" onClick={onNewMonitor}>
            <Icon name="plus" size={14} />
            New monitor
            <kbd>N</kbd>
          </button>
        }
      />
      <div className="toolbar">
        <label className="search">
          <Icon name="search" size={14} />
          <span className="visually-hidden">Filter monitors</span>
          <input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter by URL, goal or id" spellCheck={false} />
          <kbd>/</kbd>
        </label>
        <span className="toolbar-count numeric">
          {rows.length} of {data.monitors.length}
        </span>
      </div>
      <section className="panel panel-flush">
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>Page</th>
                <th>Goal</th>
                <th>Status</th>
                <th className="numeric">Changes</th>
                <th>Last change</th>
                <th>Changes every</th>
                <th>Checked</th>
                <th>Next check</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((monitor) => {
                const { host, path } = urlParts(monitor.url);
                return (
                  <tr
                    key={monitor.id}
                    className={monitor.id === selectedId ? "is-selected" : ""}
                    onClick={() => navigate({ page: "monitors", monitorId: monitor.id })}
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") navigate({ page: "monitors", monitorId: monitor.id });
                    }}
                  >
                    <td className="cell-page">
                      <span className="mono">{host}</span>
                      {path && <span className="mono dim">{path}</span>}
                    </td>
                    <td className="cell-goal">
                      <span>{monitor.goal}</span>
                      <span className="dim">{monitor.mode === "any" ? "Any change" : `${monitor.spec.keywords.length} keywords · ${monitor.spec.patterns.length} patterns`}</span>
                    </td>
                    <td>
                      <StatusText status={monitor.status} error={monitor.lastError} />
                    </td>
                    <td className="numeric">{integer(monitor.eventCount)}</td>
                    <td className="dim">{relativeTime(monitor.lastEventAt)}</td>
                    <td className="dim numeric">{duration(monitor.meanChangeIntervalSec)}</td>
                    <td className="dim">{relativeTime(monitor.lastCheckedAt)}</td>
                    <td className="dim">{monitor.status === "active" ? relativeTime(monitor.nextCheckAt) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {data.monitorsLoaded && data.monitors.length === 0 && (
            <div className="panel-empty">
              <p>No monitors yet.</p>
              <button className="button" onClick={onNewMonitor}>
                Create the first monitor
              </button>
            </div>
          )}
          {data.monitors.length > 0 && rows.length === 0 && <div className="panel-empty">No monitors match “{query}”.</div>}
        </div>
      </section>
      {selected && (
        <MonitorDrawer
          client={client}
          monitor={selected}
          freshIds={data.freshIds}
          onClose={() => navigate({ page: "monitors", monitorId: null })}
          onUpdated={data.upsertMonitor}
          onDeleted={(id) => {
            data.dropMonitor(id);
            navigate({ page: "monitors", monitorId: null });
          }}
        />
      )}
    </>
  );
};
