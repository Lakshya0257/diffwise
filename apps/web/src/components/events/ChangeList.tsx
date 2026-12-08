import type { ChangeEventView } from "@diffwise/types";
import { Fragment, useState } from "react";
import { clockTime, dayLabel, fullDateTime, percent, urlParts } from "@/lib/format";
import { Icon } from "../ui/Icon";
import { Importance } from "../ui/Importance";
import { DiffBlock } from "./DiffBlock";

const STAGE_LABEL: Record<ChangeEventView["stage"], string> = {
  lexical: "Keyword prefilter",
  cache: "Cached verdict",
  judge: "Fast judge model",
  escalation: "Escalation model",
  fallback: "Keyword rules",
};

interface RowProps {
  event: ChangeEventView;
  goal: string | undefined;
  fresh: boolean;
  open: boolean;
  onToggle: () => void;
}

const ChangeRow = ({ event, goal, fresh, open, onToggle }: RowProps) => {
  const { host, path } = urlParts(event.url);
  return (
    <li className={`change ${open ? "is-open" : ""} ${fresh ? "is-fresh" : ""}`}>
      <button className="change-summary" onClick={onToggle} aria-expanded={open}>
        <time className="change-time numeric" dateTime={event.detectedAt} title={fullDateTime(event.detectedAt)}>
          {clockTime(event.detectedAt)}
        </time>
        <Importance level={event.importance} />
        <span className="change-main">
          <span className="change-title">{event.summary}</span>
          <span className="change-meta">
            <span className="mono">
              {host}
              <span className="dim">{path}</span>
            </span>
            {goal && <span className="change-goal">{goal}</span>}
          </span>
        </span>
        <Icon name="chevron" className="change-chevron" />
      </button>
      {open && (
        <div className="change-detail">
          <DiffBlock changes={event.changes} />
          <dl className="change-facts">
            <div>
              <dt>Decided by</dt>
              <dd>{STAGE_LABEL[event.stage]}</dd>
            </div>
            <div>
              <dt>Confidence</dt>
              <dd className="numeric">{percent(event.confidence, 0)}</dd>
            </div>
            <div>
              <dt>Detected</dt>
              <dd>{fullDateTime(event.detectedAt)}</dd>
            </div>
            <div>
              <dt>Event</dt>
              <dd className="mono">{event.id}</dd>
            </div>
          </dl>
          <a className="button button-quiet button-small" href={event.url} target="_blank" rel="noreferrer">
            Open page
            <Icon name="external" size={14} />
          </a>
        </div>
      )}
    </li>
  );
};

interface Props {
  events: ChangeEventView[];
  freshIds: Set<string>;
  goals: Map<string, string>;
  grouped: boolean;
  emptyLabel: string;
}

export const ChangeList = ({ events, freshIds, goals, grouped, emptyLabel }: Props) => {
  const [openId, setOpenId] = useState<string | null>(null);
  if (events.length === 0) return <div className="panel-empty">{emptyLabel}</div>;

  let previousDay = "";
  return (
    <ul className="change-list">
      {events.map((event) => {
        const day = dayLabel(event.detectedAt);
        const showDay = grouped && day !== previousDay;
        previousDay = day;
        return (
          <Fragment key={event.id}>
            {showDay && <li className="change-day">{day}</li>}
            <ChangeRow
              event={event}
              goal={goals.get(event.monitorId)}
              fresh={freshIds.has(event.id)}
              open={openId === event.id}
              onToggle={() => setOpenId((current) => (current === event.id ? null : event.id))}
            />
          </Fragment>
        );
      })}
    </ul>
  );
};
