import type { StatsView } from "@diffwise/types";
import { integer, percent } from "@/lib/format";
import { ChartTooltip, useChartTooltip } from "../ui/ChartTooltip";

interface Stage {
  label: string;
  description: string;
  value: number;
  parent: number | null;
  nested?: boolean;
}

const stagesOf = (stats: StatsView): Stage[] => {
  const f = stats.funnel;
  return [
    { label: "Fetched", description: "Pages requested on schedule", value: f.checks, parent: null },
    { label: "Bytes differed", description: "Raw HTML changed since the last check", value: f.changed + f.noise_only, parent: 0 },
    { label: "Survived noise filter", description: "Changes outside learned volatile regions", value: f.changed, parent: 1 },
    { label: "Matched a goal", description: "Passed the keyword, pattern or section prefilter", value: f.matched_changes, parent: 2 },
    { label: "Judged by a model", description: "Matched changes without a cached verdict, sent to the fast or escalation model", value: f.judged_changes, parent: 3, nested: true },
    { label: "Alerted", description: "Matched changes found relevant to at least one goal", value: f.alerted_changes, parent: 3 },
  ];
};

const scale = (value: number, max: number): number => {
  if (value <= 0 || max <= 0) return 0;
  return Math.max(1.5, (Math.log10(value + 1) / Math.log10(max + 1)) * 100);
};

export const FunnelChart = ({ stats }: { stats: StatsView | null }) => {
  const { containerRef, tooltip, show, hide } = useChartTooltip();
  const stages = stats ? stagesOf(stats) : [];
  const max = stages[0]?.value ?? 0;

  return (
    <section className="panel">
      <header className="panel-header">
        <div>
          <h2>Check funnel</h2>
          <p>Each stage costs more than the one before it. Bars use a log scale.</p>
        </div>
      </header>
      <div className="funnel" ref={containerRef} onMouseLeave={hide}>
        <div className="funnel-head" aria-hidden="true">
          <span>Stage</span>
          <span />
          <span className="numeric">Count</span>
          <span className="numeric">Kept</span>
        </div>
        {stages.map((stage) => {
          const parent = stage.parent === null ? null : stages[stage.parent];
          const kept = parent ? (parent.value > 0 ? Math.min(1, stage.value / parent.value) : 0) : null;
          return (
            <div
              key={stage.label}
              className={`funnel-row ${stage.nested ? "is-nested" : ""}`}
              onMouseEnter={(event) =>
                show(
                  event.currentTarget.querySelector(".funnel-bar") ?? event.currentTarget,
                  <>
                    <strong>{stage.label}</strong>
                    <span>{stage.description}</span>
                    <span className="tooltip-value">
                      {integer(stage.value)}
                      {kept !== null && parent && ` · ${percent(kept)} of “${parent.label}”`}
                    </span>
                  </>,
                  "end",
                )
              }
            >
              <span className="funnel-label">{stage.label}</span>
              <span className="funnel-track">
                <span className="funnel-bar" style={{ width: `${scale(stage.value, max)}%` }} />
              </span>
              <span className="numeric funnel-count">{integer(stage.value)}</span>
              <span className="numeric funnel-kept">{kept === null ? "" : percent(kept)}</span>
            </div>
          );
        })}
        {!stats && <div className="panel-empty">Loading</div>}
        <ChartTooltip tooltip={tooltip} />
      </div>
    </section>
  );
};
