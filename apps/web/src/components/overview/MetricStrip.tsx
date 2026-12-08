import type { StatsView } from "@tripwire/types";
import { compact, percent, usd } from "@/lib/format";

interface Metric {
  label: string;
  value: string;
  detail: string;
}

const metricsOf = (stats: StatsView): Metric[] => {
  const f = stats.funnel;
  const modelCalls = f.judge_calls + f.escalations;
  const perThousand = f.checks > 0 ? (stats.llmCostUsd / f.checks) * 1000 : 0;
  return [
    { label: "Checks", value: compact(f.checks), detail: `${compact(f.fetch_failed)} failed fetches` },
    { label: "Real changes", value: compact(f.changed), detail: `${compact(f.noise_only)} noise-only filtered` },
    { label: "Checks without a model", value: percent(f.checks > 0 ? 1 - stats.llmCallRate : 0), detail: `${compact(modelCalls)} model calls` },
    { label: "Alerts", value: compact(f.alerts), detail: `${compact(f.webhooks_delivered)} webhooks delivered` },
    { label: "Model spend", value: usd(stats.llmCostUsd), detail: `${usd(perThousand)} per 1k checks` },
  ];
};

export const MetricStrip = ({ stats }: { stats: StatsView | null }) => (
  <section className="metric-strip" aria-label="Key metrics">
    {(stats ? metricsOf(stats) : Array.from({ length: 5 }, () => null)).map((metric, index) => (
      <div key={metric?.label ?? index} className="metric">
        <span className="metric-label">{metric?.label ?? " "}</span>
        <span className="metric-value">{metric?.value ?? "—"}</span>
        <span className="metric-detail">{metric?.detail ?? " "}</span>
      </div>
    ))}
  </section>
);
