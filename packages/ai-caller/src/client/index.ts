import type { LlmUsage } from "@diffwise/types";
import { generateText, NoObjectGeneratedError, Output } from "ai";
import type { z } from "zod";
import { usageCost } from "../pricing";
import { type ModelRef, parseModelRef, resolveModel } from "../providers";

(globalThis as { AI_SDK_LOG_WARNINGS?: boolean }).AI_SDK_LOG_WARNINGS = false;

export interface StructuredRequest<S extends z.ZodType> {
  model: string | ModelRef;
  system: string;
  prompt: string;
  schema: S;
  maxTokens: number;
  temperature?: number;
  timeoutMs?: number;
  reasoning?: boolean;
}

export type StructuredResult<T> =
  | { ok: true; value: T; usage: LlmUsage }
  | { ok: false; reason: "unparseable" | "truncated"; usage: LlmUsage };

const DEFAULT_TIMEOUT_MS = 120_000;

const providerOptionsFor = (ref: ModelRef, reasoning: boolean) =>
  ref.provider === "deepseek-ai" ? { deepseek: { thinking: { type: reasoning ? "enabled" : "disabled" } } } : undefined;

export const callStructured = async <S extends z.ZodType>(request: StructuredRequest<S>): Promise<StructuredResult<z.infer<S>>> => {
  const ref = typeof request.model === "string" ? parseModelRef(request.model) : request.model;
  try {
    const result = await generateText({
      model: resolveModel(ref),
      system: request.system,
      prompt: request.prompt,
      output: Output.object({ schema: request.schema }),
      maxOutputTokens: request.maxTokens,
      temperature: request.reasoning ? undefined : (request.temperature ?? 0),
      providerOptions: providerOptionsFor(ref, request.reasoning ?? false),
      maxRetries: 2,
      abortSignal: AbortSignal.timeout(request.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
    const usage = usageCost(ref.id, result.usage.inputTokens ?? 0, result.usage.outputTokens ?? 0);
    if (result.finishReason === "length") return { ok: false, reason: "truncated", usage };
    return { ok: true, value: result.output as z.infer<S>, usage };
  } catch (error) {
    if (NoObjectGeneratedError.isInstance(error)) {
      const usage = usageCost(ref.id, error.usage?.inputTokens ?? 0, error.usage?.outputTokens ?? 0);
      return { ok: false, reason: error.finishReason === "length" ? "truncated" : "unparseable", usage };
    }
    throw error;
  }
};
