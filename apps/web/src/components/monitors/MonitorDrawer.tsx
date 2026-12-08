import type { ChangeEventView, MonitorView } from "@diffwise/types";
import { useCallback, useState } from "react";
import type { DiffwiseClient } from "@/api/client";
import { useHotkey } from "@/hooks/useHotkey";
import { usePolling } from "@/hooks/usePolling";
import { duration, fullDateTime, integer, relativeTime, urlParts } from "@/lib/format";
import { ChangeList } from "../events/ChangeList";
import { Icon } from "../ui/Icon";
import { StatusText } from "../ui/Importance";

interface Props {
  client: DiffwiseClient;
  monitor: MonitorView;
  freshIds: Set<string>;
  onClose: () => void;
  onUpdated: (monitor: MonitorView) => void;
  onDeleted: (id: string) => void;
}

export const MonitorDrawer = ({ client, monitor, freshIds, onClose, onUpdated, onDeleted }: Props) => {
  const [events, setEvents] = useState<ChangeEventView[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { host, path } = urlParts(monitor.url);

  const load = useCallback(async () => {
    try {
      setEvents((await client.monitorEvents(monitor.id)).items);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to load changes");
    }
  }, [client, monitor.id]);

  usePolling(load, 5000, [client, monitor.id]);
  useHotkey("Escape", onClose);

  const toggle = async () => {
    setBusy(true);
    try {
      onUpdated(await client.setStatus(monitor.id, monitor.status === "active" ? "paused" : "active"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Update failed");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete this monitor for ${monitor.url}? Its past changes are kept.`)) return;
    setBusy(true);
    try {
      await client.deleteMonitor(monitor.id);
      onDeleted(monitor.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Delete failed");
      setBusy(false);
    }
  };

  return (
    <>
      <div className="drawer-scrim" onClick={onClose} aria-hidden="true" />
      <aside className="drawer" aria-label="Monitor details">
        <header className="drawer-header">
          <div className="drawer-title">
            <span className="mono">{host}</span>
            {path && <span className="mono dim">{path}</span>}
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </header>
        <div className="drawer-body">
          <p className="drawer-goal">{monitor.goal}</p>
          <div className="drawer-actions">
            <button className="button button-small" onClick={toggle} disabled={busy}>
              <Icon name={monitor.status === "active" ? "pause" : "play"} size={14} />
              {monitor.status === "active" ? "Pause" : "Resume"}
            </button>
            <a className="button button-small" href={monitor.url} target="_blank" rel="noreferrer">
              <Icon name="external" size={14} />
              Open page
            </a>
            <button className="button button-small button-danger" onClick={remove} disabled={busy}>
              <Icon name="trash" size={14} />
              Delete
            </button>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <dl className="facts">
            <div>
              <dt>Status</dt>
              <dd>
                <StatusText status={monitor.status} error={monitor.lastError} />
              </dd>
            </div>
            <div>
              <dt>Changes</dt>
              <dd className="numeric">{integer(monitor.eventCount)}</dd>
            </div>
            <div>
              <dt>Page changes about every</dt>
              <dd className="numeric">{duration(monitor.meanChangeIntervalSec)}</dd>
            </div>
            <div>
              <dt>Last checked</dt>
              <dd title={monitor.lastCheckedAt ? fullDateTime(monitor.lastCheckedAt) : undefined}>{relativeTime(monitor.lastCheckedAt)}</dd>
            </div>
            <div>
              <dt>Next check</dt>
              <dd>{monitor.status === "active" ? relativeTime(monitor.nextCheckAt) : "Paused"}</dd>
            </div>
            <div>
              <dt>Check at least every</dt>
              <dd className="numeric">{monitor.maxIntervalSec ? duration(monitor.maxIntervalSec) : "Adaptive"}</dd>
            </div>
            <div className="facts-wide">
              <dt>Webhook</dt>
              <dd className="mono">{monitor.webhookUrl ?? "None. Changes are available through the API and MCP."}</dd>
            </div>
            {monitor.lastError && (
              <div className="facts-wide">
                <dt>Last error</dt>
                <dd className="mono">{monitor.lastError}</dd>
              </div>
            )}
          </dl>

          <section className="drawer-section">
            <h3>Prefilter</h3>
            <p className="dim">
              {monitor.mode === "any"
                ? "Every change outside learned noise is sent to the judge."
                : "Only changed text that matches one of these reaches a model."}
            </p>
            {monitor.mode === "targeted" && (
              <div className="spec">
                {monitor.spec.sections.length > 0 && (
                  <div className="spec-group">
                    <span className="spec-label">Sections</span>
                    <div className="tokens">
                      {monitor.spec.sections.map((value) => (
                        <code key={value}>{value}</code>
                      ))}
                    </div>
                  </div>
                )}
                <div className="spec-group">
                  <span className="spec-label">Keywords</span>
                  <div className="tokens">
                    {monitor.spec.keywords.map((value) => (
                      <code key={value}>{value}</code>
                    ))}
                  </div>
                </div>
                {monitor.spec.patterns.length > 0 && (
                  <div className="spec-group">
                    <span className="spec-label">Patterns</span>
                    <div className="tokens">
                      {monitor.spec.patterns.map((value) => (
                        <code key={value}>/{value}/i</code>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="drawer-section">
            <h3>Changes</h3>
            <ChangeList events={events} freshIds={freshIds} goals={new Map()} grouped emptyLabel="No relevant changes on this page yet." />
          </section>
        </div>
      </aside>
    </>
  );
};
