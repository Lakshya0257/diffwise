import type { LlmUsage } from "@diffwise/types";

export interface ModelPrice {
  inputPerMTok: number;
  outputPerMTok: number;
}

let prices: Record<string, ModelPrice> = {};

export const setModelPricing = (table: Record<string, ModelPrice>): void => {
  prices = { ...table };
};

export const parsePricingEnv = (raw: string | undefined): Record<string, ModelPrice> => {
  if (!raw) return {};
  const parsed = JSON.parse(raw) as Record<string, { input?: number; output?: number }>;
  const table: Record<string, ModelPrice> = {};
  for (const [model, price] of Object.entries(parsed)) {
    if (typeof price?.input !== "number" || typeof price?.output !== "number") {
      throw new Error(`LLM_PRICING entry for ${model} needs numeric input and output prices per million tokens`);
    }
    table[model] = { inputPerMTok: price.input, outputPerMTok: price.output };
  }
  return table;
};

export const isPriced = (modelId: string): boolean => modelId in prices;

export const usageCost = (modelId: string, inputTokens: number, outputTokens: number): LlmUsage => {
  const price = prices[modelId];
  return {
    model: modelId,
    inputTokens,
    outputTokens,
    costMicroUsd: price ? Math.round(inputTokens * price.inputPerMTok + outputTokens * price.outputPerMTok) : 0,
  };
};
