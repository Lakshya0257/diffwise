import { parseModelRef } from "ai-caller";
import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ quiet: true });

const booleanString = (fallback: "true" | "false") =>
  z.enum(["true", "false"]).default(fallback).transform((value) => value === "true");

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(8080),
  DATABASE_URL: z.string().min(1),
  DATABASE_POOL_SIZE: z.coerce.number().int().positive().default(10),
  DATABASE_SYNCHRONIZE: booleanString("false"),
  LLM_ENABLED: booleanString("true"),
  GOAL_COMPILER_MODEL: z.string().default("deepseek-ai:DeepSeek-V4-Pro"),
  ALLOW_PRIVATE_NETWORKS: booleanString("false"),
  MAX_MONITORS_PER_ACCOUNT: z.coerce.number().int().positive().default(1000),
  MIN_MONITOR_INTERVAL_SEC: z.coerce.number().int().positive().default(300),
  TRUST_PROXY: booleanString("false"),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n");
  throw new Error(`Invalid API configuration:\n${issues}`);
}

const env = parsed.data;

parseModelRef(env.GOAL_COMPILER_MODEL);

export const apiConfig = {
  env: env.NODE_ENV,
  port: env.PORT,
  trustProxy: env.TRUST_PROXY,
  database: { url: env.DATABASE_URL, poolSize: env.DATABASE_POOL_SIZE, synchronize: env.DATABASE_SYNCHRONIZE },
  llm: { enabled: env.LLM_ENABLED, goalCompilerModel: env.GOAL_COMPILER_MODEL },
  allowPrivateNetworks: env.ALLOW_PRIVATE_NETWORKS,
  limits: { maxMonitorsPerAccount: env.MAX_MONITORS_PER_ACCOUNT, minMonitorIntervalSec: env.MIN_MONITOR_INTERVAL_SEC },
} as const;
