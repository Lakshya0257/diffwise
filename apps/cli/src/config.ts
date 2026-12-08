import os from "node:os";
import path from "node:path";
import { parseModelRef, parsePricingEnv, setModelPricing } from "ai-caller";
import dotenv from "dotenv";
import { type EngineConfig, resolveEngineConfig } from "engine";

export interface GlobalOptions {
  db?: string;
  noLlm: boolean;
  allowPrivate: boolean;
  verbose: boolean;
  json: boolean;
}

export interface CliSettings {
  dbPath: string;
  engine: EngineConfig;
  compilerModel: string;
  llmEnabled: boolean;
  llmDisabledReason: string | null;
  allowPrivateNetworks: boolean;
  minIntervalSec: number;
}

const PROVIDER_KEYS: Record<string, string[]> = {
  "deepseek-ai": ["QUBRID_API_KEY"],
  qubrid: ["QUBRID_API_KEY"],
  openai: ["OPENAI_API_KEY"],
  anthropic: ["ANTHROPIC_API_KEY"],
  gemini: ["GOOGLE_GENERATIVE_AI_API_KEY"],
  "openai-compatible": ["LLM_BASE_URL"],
};

export const tripwireHome = (): string => process.env.TRIPWIRE_HOME ?? path.join(os.homedir(), ".tripwire");

const loadEnvFiles = (): void => {
  dotenv.config({ quiet: true });
  dotenv.config({ path: path.join(tripwireHome(), ".env"), quiet: true });
};

const numberEnv = (name: string, fallback: number): number => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

const missingKeyFor = (model: string): string | null => {
  const { provider } = parseModelRef(model);
  const keys = PROVIDER_KEYS[provider] ?? [];
  return keys.find((key) => !process.env[key]) ?? null;
};

export const loadSettings = (options: GlobalOptions): CliSettings => {
  loadEnvFiles();
  const judgeModel = process.env.JUDGE_MODEL ?? "deepseek-ai:DeepSeek-V4-Flash";
  const escalationModel = process.env.ESCALATION_MODEL ?? "deepseek-ai:DeepSeek-V4-Pro";
  const compilerModel = process.env.GOAL_COMPILER_MODEL ?? escalationModel;
  setModelPricing(parsePricingEnv(process.env.LLM_PRICING));

  const missing = [judgeModel, escalationModel, compilerModel].map(missingKeyFor).find((key) => key !== null) ?? null;
  const llmDisabledReason = options.noLlm || process.env.LLM_ENABLED === "false"
    ? "disabled by flag"
    : missing
      ? `${missing} is not set`
      : null;
  const allowPrivateNetworks = options.allowPrivate || process.env.ALLOW_PRIVATE_NETWORKS === "true";
  const minIntervalSec = numberEnv("TRIPWIRE_MIN_INTERVAL_SEC", 60);

  return {
    dbPath: options.db ?? process.env.TRIPWIRE_DB ?? path.join(tripwireHome(), "tripwire.db"),
    compilerModel,
    llmEnabled: llmDisabledReason === null,
    llmDisabledReason,
    allowPrivateNetworks,
    minIntervalSec,
    engine: resolveEngineConfig({
      llm: {
        enabled: llmDisabledReason === null,
        judgeModel,
        escalationModel,
        escalationThreshold: numberEnv("ESCALATION_CONFIDENCE_THRESHOLD", 0.7),
      },
      fetch: {
        allowPrivateNetworks,
        userAgent: process.env.FETCH_USER_AGENT ?? "TripwireBot/0.1",
        hostMinIntervalMs: numberEnv("HOST_MIN_INTERVAL_MS", 1000),
        probeDelayMs: numberEnv("PROBE_DELAY_MS", 2000),
      },
      checks: { concurrency: numberEnv("TRIPWIRE_CONCURRENCY", 8), pollIntervalMs: 1000, leaseSec: 180 },
      schedule: {
        minIntervalSec,
        maxIntervalSec: numberEnv("TRIPWIRE_MAX_INTERVAL_SEC", 86_400),
      },
      stats: { flushIntervalMs: 2000 },
    }),
  };
};
