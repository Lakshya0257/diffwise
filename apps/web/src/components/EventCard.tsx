import type { ChangeEventView } from "@tripwire/types";
import { hostOf, timeFrom } from "@/lib/format";
import { DiffView } from "./DiffView";

const STAGE_LABEL: Record<ChangeEventView["stage"], string> = {
  lexical: "keyword",
  cache: "cached verdict",
  judge: "fast judge model",
  escalation: "escalation model",
  fallback: "rule fallback",
};

interface Props {
  event: ChangeEventView;
  fresh: boolean;
  goal?: string;
}

export const EventCard = ({ event, fresh, goal }: Props) => (
  <article className={`event ${fresh ? "event-fresh" : ""}`}>
    <header className="event-head">
      <span className={`pill importance-${event.importance}`}>{event.importance}</span>
      <a className="event-host" href={event.url} target="_blank" rel="noreferrer">
        {hostOf(event.url)}
      </a>
      <time className="muted" dateTime={event.detectedAt} title={new Date(event.detectedAt).toLocaleString()}>
        {timeFrom(event.detectedAt)}
      </time>
    </header>
    <p className="event-summary">{event.summary}</p>
    {goal && <p className="event-goal">Goal: {goal}</p>}
    <DiffView changes={event.changes} />
    <footer className="event-foot muted">
      <span>decided by {STAGE_LABEL[event.stage]}</span>
      <span>confidence {Math.round(event.confidence * 100)}%</span>
    </footer>
  </article>
);
