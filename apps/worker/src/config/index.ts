import { parseModelRef, parsePricingEnv, setModelPricing } from "ai-caller";
import dotenv from "dotenv";
import { resolveEngineConfig } from "engine";
import { z } from "zod";

dotenv.config({ quiet: true });

const booleanString = (fallback: "true" | "false") =>
  z.enum(["true", "false"]).default(fallback).transform((value) => value === "true");

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATABASE_URL: z.string().min(1),
  DATABASE_POOL_SIZE: z.coerce.number().int().positive().default(20),
  LLM_ENABLED: booleanString("true"),
  JUDGE_MODEL: z.string().default("deepseek-ai:DeepSeek-V4-Flash"),
  ESCALATION_MODEL: z.string().default("deepseek-ai:DeepSeek-V4-Pro"),
  LLM_PRICING: z.string().optional(),
  ESCALATION_CONFIDENCE_THRESHOLD: z.coerce.number().min(0).max(1).default(0.7),
  FETCH_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
  FETCH_MAX_BYTES: z.coerce.number().int().positive().default(5 * 1024 * 1024),
  FETCH_USER_AGENT: z.string().default("DiffwiseBot/0.1"),
  ALLOW_PRIVATE_NETWORKS: booleanString("false"),
  HOST_MIN_INTERVAL_MS: z.coerce.number().int().nonnegative().default(1000),
  PROBE_DELAY_MS: z.coerce.number().int().nonnegative().default(2000),
  WORKER_CONCURRENCY: z.coerce.number().int().positive().default(32),
  WORKER_POLL_INTERVAL_MS: z.coerce.number().int().positive().default(1000),
  WORKER_LEASE_SEC: z.coerce.number().int().positive().default(300),
  SCHEDULE_MIN_INTERVAL_SEC: z.coerce.number().int().positive().default(300),
  SCHEDULE_MAX_INTERVAL_SEC: z.coerce.number().int().positive().default(86_400),
  SCHEDULE_TARGET_CHANGE_PROBABILITY: z.coerce.number().gt(0).lt(1).default(0.3),
  PAGE_FAILURE_LIMIT: z.coerce.number().int().positive().default(20),
  DELIVERY_CONCURRENCY: z.coerce.number().int().positive().default(16),
  DELIVERY_MAX_ATTEMPTS: z.coerce.number().int().positive().default(8),
  DELIVERY_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
  STATS_FLUSH_INTERVAL_MS: z.coerce.number().int().positive().default(5000),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n");
  throw new Error(`Invalid worker configuration:\n${issues}`);
}

const env = parsed.data;

parseModelRef(env.JUDGE_MODEL);
parseModelRef(env.ESCALATION_MODEL);
setModelPricing(parsePricingEnv(env.LLM_PRICING));

export const engineConfig = resolveEngineConfig({
  llm: {
    enabled: env.LLM_ENABLED,
    judgeModel: env.JUDGE_MODEL,
    escalationModel: env.ESCALATION_MODEL,
    escalationThreshold: env.ESCALATION_CONFIDENCE_THRESHOLD,
  },
  fetch: {
    timeoutMs: env.FETCH_TIMEOUT_MS,
    maxBytes: env.FETCH_MAX_BYTES,
    userAgent: env.FETCH_USER_AGENT,
    allowPrivateNetworks: env.ALLOW_PRIVATE_NETWORKS,
    hostMinIntervalMs: env.HOST_MIN_INTERVAL_MS,
    probeDelayMs: env.PROBE_DELAY_MS,
  },
  checks: {
    concurrency: env.WORKER_CONCURRENCY,
    pollIntervalMs: env.WORKER_POLL_INTERVAL_MS,
    leaseSec: env.WORKER_LEASE_SEC,
    failureLimit: env.PAGE_FAILURE_LIMIT,
  },
  schedule: {
    minIntervalSec: env.SCHEDULE_MIN_INTERVAL_SEC,
    maxIntervalSec: env.SCHEDULE_MAX_INTERVAL_SEC,
    targetChangeProbability: env.SCHEDULE_TARGET_CHANGE_PROBABILITY,
  },
  stats: { flushIntervalMs: env.STATS_FLUSH_INTERVAL_MS },
});

export const workerConfig = {
  env: env.NODE_ENV,
  database: { url: env.DATABASE_URL, poolSize: env.DATABASE_POOL_SIZE },
  delivery: {
    concurrency: env.DELIVERY_CONCURRENCY,
    maxAttempts: env.DELIVERY_MAX_ATTEMPTS,
    timeoutMs: env.DELIVERY_TIMEOUT_MS,
    pollIntervalMs: env.WORKER_POLL_INTERVAL_MS,
  },
} as const;
