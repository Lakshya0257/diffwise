import type { FunnelMetric } from "@tripwire/types";
import { FunnelStat, pgService } from "postgres-lib";

const pending = new Map<FunnelMetric, number>();

export const statsService = () => {
  const increment = (metric: FunnelMetric, by = 1): void => {
    if (by <= 0) return;
    pending.set(metric, (pending.get(metric) ?? 0) + by);
  };

  const flush = async (): Promise<void> => {
    if (pending.size === 0) return;
    const entries = [...pending.entries()];
    pending.clear();
    const values = entries.map((_, index) => `(current_date, $${index * 2 + 1}, $${index * 2 + 2})`).join(", ");
    try {
      await pgService
        .createServiceLib(FunnelStat)
        .query(
          `insert into funnel_stats (day, metric, value) values ${values}
           on conflict (day, metric) do update set value = funnel_stats.value + excluded.value`,
          entries.flat(),
        );
    } catch (error) {
      for (const [metric, value] of entries) increment(metric, value);
      throw error;
    }
  };

  return { increment, flush };
};
