import type { ChangeEventView, MonitorView } from "@tripwire/types";
import { EventCard } from "./EventCard";

interface Props {
  events: ChangeEventView[];
  freshIds: Set<string>;
  monitors: MonitorView[];
  selected: MonitorView | null;
  error: string | null;
  onClearSelection: () => void;
}

export const EventFeed = ({ events, freshIds, monitors, selected, error, onClearSelection }: Props) => {
  const goals = new Map(monitors.map((monitor) => [monitor.id, monitor.goal]));
  const visible = selected ? events.filter((event) => event.monitorId === selected.id) : events;

  return (
    <section className="panel feed">
      <header className="panel-head">
        <div>
          <h2>
            Live changes <span className="live-dot" aria-hidden="true" />
          </h2>
          <p className="muted">{selected ? `Filtered to ${selected.url}` : "Relevant changes across every monitor, newest first"}</p>
        </div>
        {selected && (
          <button className="button ghost small" onClick={onClearSelection}>
            Show all
          </button>
        )}
      </header>
      {error && <div className="form-error">{error}</div>}
      {visible.length === 0 ? (
        <div className="empty">
          <p>No relevant changes yet.</p>
          <p className="muted">Noise such as timestamps and rotating banners is filtered out, so this stays quiet until something matters.</p>
        </div>
      ) : (
        <div className="event-list">
          {visible.map((event) => (
            <EventCard key={event.id} event={event} fresh={freshIds.has(event.id)} goal={selected ? undefined : goals.get(event.monitorId)} />
          ))}
        </div>
      )}
    </section>
  );
};
