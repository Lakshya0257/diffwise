import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { LlmUsage } from "@tripwire/types";
import type { z } from "zod";
import { usageCost } from "../pricing";

export type Effort = "low" | "medium" | "high";

export interface StructuredRequest<S extends z.ZodType> {
  model: string;
  system: string;
  prompt: string;
  schema: S;
  effort: Effort;
  maxTokens: number;
}

export type StructuredResult<T> =
  | { ok: true; value: T; usage: LlmUsage; servedBy: string }
  | { ok: false; reason: "refusal" | "unparseable" | "truncated"; usage: LlmUsage };

const SERVER_FALLBACK_MODELS = new Set(["claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-2", "claude-opus-5"]);
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

let client: Anthropic | null = null;

export const getAnthropicClient = (): Anthropic => {
  client ??= new Anthropic({ timeout: 60_000, maxRetries: 2 });
  return client;
};

export const callStructured = async <S extends z.ZodType>(request: StructuredRequest<S>): Promise<StructuredResult<z.infer<S>>> => {
  const anthropic = getAnthropicClient();
  const base = {
    model: request.model,
    max_tokens: request.maxTokens,
    system: request.system,
    messages: [{ role: "user" as const, content: request.prompt }],
  };

  if (SERVER_FALLBACK_MODELS.has(request.model)) {
    const response = await anthropic.beta.messages.parse({
      ...base,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      output_config: { effort: request.effort, format: betaZodOutputFormat(request.schema) },
    });
    const usage = usageCost(response.model, response.usage);
    if (response.stop_reason === "refusal") return { ok: false, reason: "refusal", usage };
    if (response.stop_reason === "max_tokens") return { ok: false, reason: "truncated", usage };
    if (response.parsed_output == null) return { ok: false, reason: "unparseable", usage };
    return { ok: true, value: response.parsed_output as z.infer<S>, usage, servedBy: response.model };
  }

  const response = await anthropic.messages.parse({
    ...base,
    output_config: { effort: request.effort, format: zodOutputFormat(request.schema) },
  });
  const usage = usageCost(response.model, response.usage);
  if (response.stop_reason === "refusal") return { ok: false, reason: "refusal", usage };
  if (response.stop_reason === "max_tokens") return { ok: false, reason: "truncated", usage };
  if (response.parsed_output == null) return { ok: false, reason: "unparseable", usage };
  return { ok: true, value: response.parsed_output as z.infer<S>, usage, servedBy: response.model };
};
