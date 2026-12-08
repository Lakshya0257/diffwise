import { z } from "zod";

const schema = z.object({
  DIFFWISE_API_URL: z.string().url().default("http://localhost:8080"),
  DIFFWISE_API_KEY: z.string().min(1, "DIFFWISE_API_KEY is required"),
  DIFFWISE_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
});

export const loadMcpConfig = () => {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n"));
  }
  return {
    apiUrl: parsed.data.DIFFWISE_API_URL.replace(/\/$/, ""),
    apiKey: parsed.data.DIFFWISE_API_KEY,
    timeoutMs: parsed.data.DIFFWISE_TIMEOUT_MS,
  };
};

export type McpConfig = ReturnType<typeof loadMcpConfig>;
