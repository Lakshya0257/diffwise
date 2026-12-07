import { z } from "zod";

const schema = z.object({
  TRIPWIRE_API_URL: z.string().url().default("http://localhost:8080"),
  TRIPWIRE_API_KEY: z.string().min(1, "TRIPWIRE_API_KEY is required"),
  TRIPWIRE_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
});

export const loadMcpConfig = () => {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n"));
  }
  return {
    apiUrl: parsed.data.TRIPWIRE_API_URL.replace(/\/$/, ""),
    apiKey: parsed.data.TRIPWIRE_API_KEY,
    timeoutMs: parsed.data.TRIPWIRE_TIMEOUT_MS,
  };
};

export type McpConfig = ReturnType<typeof loadMcpConfig>;
