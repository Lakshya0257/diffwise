import type { MonitorView } from "@diffwise/types";
import { RANGE_OPTIONS, type DashboardData } from "@/hooks/useDashboardData";
import { PageHeader } from "../Shell";
import { ChangeList } from "../events/ChangeList";
import { DailyChart } from "./DailyChart";
import { FunnelChart } from "./FunnelChart";
import { MetricStrip } from "./MetricStrip";

interface Props {
  data: DashboardData;
  onNewMonitor: () => void;
}

export const OverviewPage = ({ data, onNewMonitor }: Props) => {
  const series = data.stats?.series ?? [];
  const goals = new Map(data.monitors.map((monitor: MonitorView) => [monitor.id, monitor.goal]));

  return (
    <>
      <PageHeader
        title="Overview"
        description="How much work the cascade avoided, and what it surfaced."
        actions={
          <>
            <div className="segmented" role="group" aria-label="Time range">
              {RANGE_OPTIONS.map((option) => (
                <button key={option} className={option === data.days ? "active" : ""} onClick={() => data.setDays(option)} aria-pressed={option === data.days}>
                  {option}d
                </button>
              ))}
            </div>
            <button className="button button-primary" onClick={onNewMonitor}>
              New monitor
            </button>
          </>
        }
      />
      <MetricStrip stats={data.stats} />
      <div className="overview-grid">
        <FunnelChart stats={data.stats} />
        <section className="panel">
          <header className="panel-header">
            <div>
              <h2>Daily activity</h2>
              <p>Per calendar day, UTC.</p>
            </div>
          </header>
          <div className="daily-grid">
            <DailyChart title="Checks" unit="checks" series={series} pick={(point) => point.checks} />
            <DailyChart title="Model calls" unit="model calls" series={series} pick={(point) => point.modelCalls} />
            <DailyChart title="Alerts" unit="alerts" series={series} pick={(point) => point.alerts} />
          </div>
        </section>
      </div>
      <section className="panel">
        <header className="panel-header">
          <div>
            <h2>Latest changes</h2>
            <p>The most recent relevant changes across all monitors.</p>
          </div>
          <a className="button button-quiet" href="#/changes">
            View all
          </a>
        </header>
        <ChangeList events={data.events.slice(0, 6)} freshIds={data.freshIds} goals={goals} grouped={false} emptyLabel="Nothing relevant has changed yet." />
      </section>
    </>
  );
};
