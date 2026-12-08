import type { Importance } from "@tripwire/types";
import { useState } from "react";
import type { DashboardData } from "@/hooks/useDashboardData";
import { urlParts } from "@/lib/format";
import { PageHeader } from "../Shell";
import { ChangeList } from "./ChangeList";

const LEVELS: Array<Importance | "all"> = ["all", "high", "medium", "low"];

export const ChangesPage = ({ data }: { data: DashboardData }) => {
  const [level, setLevel] = useState<Importance | "all">("all");
  const [monitorId, setMonitorId] = useState("all");
  const goals = new Map(data.monitors.map((monitor) => [monitor.id, monitor.goal]));
  const events = data.events.filter(
    (event) => (level === "all" || event.importance === level) && (monitorId === "all" || event.monitorId === monitorId),
  );

  return (
    <>
      <PageHeader title="Changes" description="Every change a goal cared about, newest first. Select a row to see the diff." />
      <div className="toolbar">
        <div className="segmented" role="group" aria-label="Importance">
          {LEVELS.map((option) => (
            <button key={option} className={option === level ? "active" : ""} onClick={() => setLevel(option)} aria-pressed={option === level}>
              {option === "all" ? "All" : option[0]?.toUpperCase() + option.slice(1)}
            </button>
          ))}
        </div>
        <label className="select">
          <span className="visually-hidden">Monitor</span>
          <select value={monitorId} onChange={(event) => setMonitorId(event.target.value)}>
            <option value="all">All monitors</option>
            {data.monitors.map((monitor) => {
              const { host, path } = urlParts(monitor.url);
              return (
                <option key={monitor.id} value={monitor.id}>
                  {host}
                  {path} · {monitor.goal}
                </option>
              );
            })}
          </select>
        </label>
        <span className="toolbar-count numeric">
          {events.length} {events.length === 1 ? "change" : "changes"}
        </span>
      </div>
      <section className="panel panel-flush">
        <ChangeList events={events} freshIds={data.freshIds} goals={goals} grouped emptyLabel="No changes match these filters." />
      </section>
    </>
  );
};
