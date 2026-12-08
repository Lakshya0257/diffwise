import type { Block, NoiseKeyStats, NoiseState } from "@diffwise/types";

export interface NoisePolicy {
  minObservations: number;
  irrelevantRatio: number;
  maxKeys: number;
}

export const DEFAULT_NOISE_POLICY: NoisePolicy = {
  minObservations: 10,
  irrelevantRatio: 0.8,
  maxKeys: 2000,
};

const hashesByKey = (blocks: readonly Block[]): Map<string, string> => {
  const grouped = new Map<string, string[]>();
  for (const block of blocks) {
    const list = grouped.get(block.key) ?? [];
    list.push(block.hash);
    grouped.set(block.key, list);
  }
  const signatures = new Map<string, string>();
  for (const [key, hashes] of grouped) signatures.set(key, hashes.sort().join(","));
  return signatures;
};

const statsFor = (state: NoiseState, key: string): NoiseKeyStats =>
  state[key] ?? { seen: 0, irrelevantFlips: 0, probeVolatile: false };

const prune = (state: NoiseState, maxKeys: number): NoiseState => {
  const entries = Object.entries(state);
  if (entries.length <= maxKeys) return state;
  entries.sort(([, a], [, b]) => Number(b.probeVolatile) - Number(a.probeVolatile) || b.seen - a.seen);
  return Object.fromEntries(entries.slice(0, maxKeys));
};

export const isVolatileKey = (stats: NoiseKeyStats | undefined, policy: NoisePolicy = DEFAULT_NOISE_POLICY): boolean => {
  if (!stats) return false;
  if (stats.probeVolatile) return true;
  return stats.seen >= policy.minObservations && stats.irrelevantFlips / stats.seen >= policy.irrelevantRatio;
};

export const learnFromProbe = (
  state: NoiseState,
  first: readonly Block[],
  second: readonly Block[],
  policy: NoisePolicy = DEFAULT_NOISE_POLICY,
): NoiseState => {
  const left = hashesByKey(first);
  const right = hashesByKey(second);
  const next: NoiseState = { ...state };
  for (const key of new Set([...left.keys(), ...right.keys()])) {
    if (left.get(key) !== right.get(key)) next[key] = { ...statsFor(next, key), probeVolatile: true };
  }
  return prune(next, policy.maxKeys);
};

export const observeChange = (
  state: NoiseState,
  previous: readonly Block[],
  current: readonly Block[],
  irrelevantKeys: ReadonlySet<string>,
  policy: NoisePolicy = DEFAULT_NOISE_POLICY,
): NoiseState => {
  const next: NoiseState = { ...state };
  const keys = new Set([...previous.map((block) => block.key), ...current.map((block) => block.key)]);
  for (const key of keys) {
    const stats = statsFor(next, key);
    next[key] = {
      ...stats,
      seen: stats.seen + 1,
      irrelevantFlips: stats.irrelevantFlips + (irrelevantKeys.has(key) ? 1 : 0),
    };
  }
  return prune(next, policy.maxKeys);
};

export const filterNoise = (
  state: NoiseState,
  blocks: readonly Block[],
  policy: NoisePolicy = DEFAULT_NOISE_POLICY,
): Block[] => blocks.filter((block) => !isVolatileKey(state[block.key], policy));
