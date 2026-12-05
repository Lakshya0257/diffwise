import type { LlmUsage } from "@tripwire/types";

interface ModelPrice {
  inputPerMTok: number;
  outputPerMTok: number;
}

const PRICES: Record<string, ModelPrice> = {
  "claude-haiku-5-5": { inputPerMTok: 0.1, outputPerMTok: 0.5 },
  "claude-sonnet-5-5": { inputPerMTok: 2, outputPerMTok: 10 },
  "claude-opus-5-5": { inputPerMTok: 4, outputPerMTok: 20 },
  "claude-fable-5-2": { inputPerMTok: 8, outputPerMTok: 40 },
};

const FALLBACK_PRICE: ModelPrice = { inputPerMTok: 4, outputPerMTok: 20 };

export interface RawUsage {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

export const usageCost = (model: string, usage: RawUsage): LlmUsage => {
  const price = PRICES[model] ?? FALLBACK_PRICE;
  const cacheRead = usage.cache_read_input_tokens ?? 0;
  const cacheWrite = usage.cache_creation_input_tokens ?? 0;
  const costMicroUsd =
    usage.input_tokens * price.inputPerMTok +
    cacheRead * price.inputPerMTok * 0.1 +
    cacheWrite * price.inputPerMTok * 1.25 +
    usage.output_tokens * price.outputPerMTok;
  return {
    model,
    inputTokens: usage.input_tokens + cacheRead + cacheWrite,
    outputTokens: usage.output_tokens,
    costMicroUsd: Math.round(costMicroUsd),
  };
};
