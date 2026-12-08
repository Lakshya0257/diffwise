import type { ChangeObservation } from "@diffwise/types";

export interface ChangeRateOptions {
  decay: number;
  priorIntervalSec: number;
  priorWeight: number;
  minRate: number;
  maxRate: number;
}

export interface IntervalBounds {
  minSec: number;
  maxSec: number;
}

export const DEFAULT_CHANGE_RATE_OPTIONS: ChangeRateOptions = {
  decay: 0.97,
  priorIntervalSec: 86_400,
  priorWeight: 1,
  minRate: 1e-9,
  maxRate: 1,
};

export const MAX_OBSERVATIONS = 64;

interface WeightedObservation {
  intervalSec: number;
  changed: boolean;
  weight: number;
}

const medianInterval = (observations: readonly WeightedObservation[]): number | null => {
  if (observations.length === 0) return null;
  const sorted = observations.map((entry) => entry.intervalSec).sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? null;
};

const weighted = (observations: readonly ChangeObservation[], options: ChangeRateOptions): WeightedObservation[] => {
  const recent = observations.slice(-MAX_OBSERVATIONS);
  const list: WeightedObservation[] = recent
    .filter((entry) => entry.intervalSec > 0)
    .map((entry, index) => ({
      intervalSec: entry.intervalSec,
      changed: entry.changed,
      weight: options.decay ** (recent.length - 1 - index),
    }));
  const priorScale = medianInterval(list) ?? options.priorIntervalSec;
  list.push({ intervalSec: priorScale, changed: true, weight: options.priorWeight });
  list.push({ intervalSec: priorScale, changed: false, weight: options.priorWeight });
  return list;
};

const scoreGradient = (rate: number, observations: readonly WeightedObservation[]): number => {
  let gradient = 0;
  for (const entry of observations) {
    gradient += entry.changed
      ? (entry.weight * entry.intervalSec) / Math.expm1(rate * entry.intervalSec)
      : -entry.weight * entry.intervalSec;
  }
  return gradient;
};

export const estimateChangeRate = (
  observations: readonly ChangeObservation[],
  options: ChangeRateOptions = DEFAULT_CHANGE_RATE_OPTIONS,
): number => {
  const list = weighted(observations, options);
  let low = Math.log(options.minRate);
  let high = Math.log(options.maxRate);
  if (scoreGradient(Math.exp(low), list) <= 0) return options.minRate;
  if (scoreGradient(Math.exp(high), list) >= 0) return options.maxRate;
  for (let iteration = 0; iteration < 80; iteration++) {
    const mid = (low + high) / 2;
    if (scoreGradient(Math.exp(mid), list) > 0) low = mid;
    else high = mid;
  }
  return Math.exp((low + high) / 2);
};

export const nextIntervalSec = (rate: number, targetProbability: number, bounds: IntervalBounds): number => {
  const ideal = -Math.log(1 - targetProbability) / Math.max(rate, 1e-12);
  return Math.round(Math.min(bounds.maxSec, Math.max(bounds.minSec, ideal)));
};

export const failureBackoffSec = (consecutiveFailures: number, bounds: IntervalBounds): number =>
  Math.round(Math.min(bounds.maxSec, bounds.minSec * 2 ** Math.min(consecutiveFailures, 16)));

export const appendObservation = (
  observations: readonly ChangeObservation[],
  observation: ChangeObservation,
): ChangeObservation[] => [...observations, observation].slice(-MAX_OBSERVATIONS);

export const probabilityOfChange = (rate: number, intervalSec: number): number => 1 - Math.exp(-rate * intervalSec);
