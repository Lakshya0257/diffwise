import type { DailyPoint } from "@diffwise/types";
import { compact, integer, shortDay } from "@/lib/format";
import { ChartTooltip, useChartTooltip } from "../ui/ChartTooltip";

interface Props {
  title: string;
  unit: string;
  series: DailyPoint[];
  pick: (point: DailyPoint) => number;
}

const niceMax = (value: number): number => {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((candidate) => candidate * magnitude >= value) ?? 10;
  return step * magnitude;
};

export const DailyChart = ({ title, unit, series, pick }: Props) => {
  const { containerRef, tooltip, show, hide } = useChartTooltip();
  const values = series.map(pick);
  const total = values.reduce((sum, value) => sum + value, 0);
  const top = niceMax(Math.max(0, ...values));
  const first = series[0];
  const last = series[series.length - 1];

  return (
    <figure className="daily-chart">
      <figcaption>
        <span className="daily-title">{title}</span>
        <span className="daily-total numeric">{compact(total)}</span>
      </figcaption>
      <div className="daily-plot" ref={containerRef} onMouseLeave={hide}>
        <span className="daily-axis-max numeric">{compact(top)}</span>
        <div className="daily-columns" role="img" aria-label={`${title} per day, ${integer(total)} in total`}>
          {series.map((point) => {
            const value = pick(point);
            return (
              <button
                key={point.day}
                type="button"
                className="daily-slot"
                onMouseEnter={(event) =>
                  show(
                    event.currentTarget.firstElementChild as HTMLElement,
                    <>
                      <strong>{shortDay(point.day)}</strong>
                      <span className="tooltip-value">
                        {integer(value)} {unit}
                      </span>
                    </>,
                  )
                }
                onFocus={(event) =>
                  show(
                    event.currentTarget.firstElementChild as HTMLElement,
                    <>
                      <strong>{shortDay(point.day)}</strong>
                      <span className="tooltip-value">
                        {integer(value)} {unit}
                      </span>
                    </>,
                  )
                }
                onBlur={hide}
                aria-label={`${shortDay(point.day)}: ${integer(value)} ${unit}`}
              >
                <span className={`daily-column ${value === 0 ? "is-zero" : ""}`} style={{ height: `${value === 0 ? 0 : Math.max(2, (value / top) * 100)}%` }} />
              </button>
            );
          })}
        </div>
        <div className="daily-axis-x" aria-hidden="true">
          <span>{first ? shortDay(first.day) : ""}</span>
          <span>{last ? shortDay(last.day) : ""}</span>
        </div>
        <ChartTooltip tooltip={tooltip} />
      </div>
    </figure>
  );
};
