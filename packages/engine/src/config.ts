import type { EngineConfig } from "./types";

export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  llm: {
    enabled: true,
    judgeModel: "deepseek-ai:DeepSeek-V4-Flash",
    escalationModel: "deepseek-ai:DeepSeek-V4-Pro",
    escalationThreshold: 0.7,
  },
  fetch: {
    timeoutMs: 15_000,
    maxBytes: 5 * 1024 * 1024,
    userAgent: "TripwireBot/0.1",
    allowPrivateNetworks: false,
    hostMinIntervalMs: 1000,
    probeDelayMs: 2000,
  },
  checks: { concurrency: 32, pollIntervalMs: 1000, leaseSec: 300, failureLimit: 20 },
  schedule: { minIntervalSec: 300, maxIntervalSec: 86_400, targetChangeProbability: 0.3 },
  stats: { flushIntervalMs: 5000 },
  verdictCacheDays: 30,
};

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };

export const resolveEngineConfig = (overrides: DeepPartial<EngineConfig> = {}): EngineConfig => {
  const base = DEFAULT_ENGINE_CONFIG;
  const config: EngineConfig = {
    llm: { ...base.llm, ...overrides.llm },
    fetch: { ...base.fetch, ...overrides.fetch },
    checks: { ...base.checks, ...overrides.checks },
    schedule: { ...base.schedule, ...overrides.schedule },
    stats: { ...base.stats, ...overrides.stats },
    verdictCacheDays: overrides.verdictCacheDays ?? base.verdictCacheDays,
  };
  config.schedule.minIntervalSec = Math.min(config.schedule.minIntervalSec, config.schedule.maxIntervalSec);
  return config;
};

export type EngineConfigOverrides = DeepPartial<EngineConfig>;
