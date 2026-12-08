import type { StatsView } from "@tripwire/types";
import { useAnimatedNumber } from "@/hooks/useAnimatedNumber";
import { compactNumber, percent, usd } from "@/lib/format";

interface Props {
  stats: StatsView | null;
  days: number;
  onDaysChange: (days: number) => void;
}

interface Stage {
  label: string;
  hint: string;
  value: number;
  tone: "base" | "accent" | "warn";
}

const stagesOf = (stats: StatsView): Stage[] => {
  const f = stats.funnel;
  return [
    { label: "Checks", hint: "pages fetched", value: f.checks, tone: "base" },
    { label: "Bytes changed", hint: "raw page differed", value: f.changed + f.noise_only, tone: "base" },
    { label: "Real changes", hint: "after learned noise filter", value: f.changed, tone: "base" },
    { label: "Goal match", hint: "keyword prefilter passed", value: f.matched_changes, tone: "base" },
    { label: "Sent to a model", hint: "judged by an LLM", value: f.judged_changes, tone: "warn" },
    { label: "Alerted", hint: "relevant to a goal", value: f.alerted_changes, tone: "accent" },
  ];
};

const widthFor = (value: number, max: number): number => {
  if (max <= 0 || value <= 0) return 0;
  return Math.max(2, (Math.log10(value + 1) / Math.log10(max + 1)) * 100);
};

const AnimatedValue = ({ value }: { value: number }) => {
  const animated = useAnimatedNumber(value);
  return <>{compactNumber(Math.round(animated))}</>;
};

export const Funnel = ({ stats, days, onDaysChange }: Props) => {
  const stages = stats ? stagesOf(stats) : [];
  const max = stages[0]?.value ?? 0;
  const llmCalls = stats ? stats.funnel.judge_calls + stats.funnel.escalations : 0;
  const skipped = stats && stats.funnel.checks > 0 ? 1 - stats.llmCallRate : 0;

  return (
    <section className="panel funnel">
      <header className="panel-head">
        <div>
          <h2>Check funnel</h2>
          <p className="muted">Every stage is cheaper than the next. Only survivors reach a model.</p>
        </div>
        <div className="segmented" role="tablist" aria-label="Time range">
          {[1, 7, 30].map((option) => (
            <button key={option} className={option === days ? "active" : ""} onClick={() => onDaysChange(option)} role="tab" aria-selected={option === days}>
              {option === 1 ? "24h" : `${option}d`}
            </button>
          ))}
        </div>
      </header>

      <div className="funnel-body">
        <ol className="stages">
          {stages.map((stage) => (
            <li key={stage.label} className={`stage tone-${stage.tone}`}>
              <div className="stage-label">
                <span>{stage.label}</span>
                <small>{stage.hint}</small>
              </div>
              <div className="stage-track">
                <div className="stage-bar" style={{ width: `${widthFor(stage.value, max)}%` }} />
              </div>
              <div className="stage-value">
                <AnimatedValue value={stage.value} />
              </div>
            </li>
          ))}
          {!stats && <li className="stage-empty">Loading funnel…</li>}
        </ol>

        <div className="kpis">
          <div className="kpi">
            <span className="kpi-label">Checks that never touched an LLM</span>
            <span className="kpi-value accent">{stats ? percent(skipped) : "—"}</span>
          </div>
          <div className="kpi">
            <span className="kpi-label">LLM spend</span>
            <span className="kpi-value">{stats ? usd(stats.llmCostUsd) : "—"}</span>
          </div>
          <div className="kpi">
            <span className="kpi-label">Cost per 1k checks</span>
            <span className="kpi-value">
              {stats && stats.funnel.checks > 0 ? usd((stats.llmCostUsd / stats.funnel.checks) * 1000) : "—"}
            </span>
          </div>
          <div className="kpi-split">
            <div className="kpi">
              <span className="kpi-label">Model calls</span>
              <span className="kpi-value">{stats ? compactNumber(llmCalls) : "—"}</span>
            </div>
            <div className="kpi">
              <span className="kpi-label">Alerts sent</span>
              <span className="kpi-value">{stats ? compactNumber(stats.funnel.alerts) : "—"}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
