import type { MonitorView } from "@tripwire/types";
import { hostOf, timeFrom } from "@/lib/format";

interface Props {
  monitors: MonitorView[];
  selectedId: string | null;
  loading: boolean;
  onSelect: (id: string | null) => void;
  onToggle: (monitor: MonitorView) => void;
  onDelete: (monitor: MonitorView) => void;
  onCreate: () => void;
}

export const MonitorList = ({ monitors, selectedId, loading, onSelect, onToggle, onDelete, onCreate }: Props) => (
  <section className="panel monitors">
    <header className="panel-head">
      <div>
        <h2>Monitors</h2>
        <p className="muted">{monitors.length} watching</p>
      </div>
      <button className="button primary" onClick={onCreate}>
        New monitor
      </button>
    </header>

    {monitors.length === 0 && !loading && (
      <div className="empty">
        <p>No monitors yet.</p>
        <button className="button" onClick={onCreate}>
          Watch your first page
        </button>
      </div>
    )}

    <ul className="monitor-list">
      {monitors.map((monitor) => {
        const selected = monitor.id === selectedId;
        return (
          <li key={monitor.id} className={`monitor ${selected ? "selected" : ""} ${monitor.status}`}>
            <button className="monitor-main" onClick={() => onSelect(selected ? null : monitor.id)} aria-pressed={selected}>
              <div className="monitor-top">
                <span className={`dot ${monitor.status}`} aria-hidden="true" />
                <span className="monitor-host">{hostOf(monitor.url)}</span>
                <span className="pill subtle">{monitor.mode === "any" ? "any change" : "targeted"}</span>
              </div>
              <p className="monitor-goal">{monitor.goal}</p>
              <div className="monitor-meta muted">
                <span>checked {timeFrom(monitor.lastCheckedAt)}</span>
                <span>{monitor.status === "active" ? `next ${timeFrom(monitor.nextCheckAt)}` : "paused"}</span>
                {monitor.webhookUrl && <span>webhook</span>}
              </div>
            </button>
            <div className="monitor-actions">
              <button className="button small ghost" onClick={() => onToggle(monitor)}>
                {monitor.status === "active" ? "Pause" : "Resume"}
              </button>
              <button className="button small ghost danger" onClick={() => onDelete(monitor)}>
                Delete
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  </section>
);
