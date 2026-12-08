import { createAnthropic } from "@ai-sdk/anthropic";
import { createDeepSeek } from "@ai-sdk/deepseek";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

export type ProviderId = "deepseek-ai" | "qubrid" | "openai" | "anthropic" | "gemini" | "openai-compatible";

export interface ModelRef {
  provider: ProviderId;
  model: string;
  id: string;
}

const QUBRID_BASE_URL = "https://platform.qubrid.com/v1";

const PROVIDERS: Record<ProviderId, (model: string) => LanguageModel> = {
  "deepseek-ai": (model) =>
    createDeepSeek({
      apiKey: process.env.QUBRID_API_KEY,
      baseURL: process.env.QUBRID_BASE_URL ?? QUBRID_BASE_URL,
    }).languageModel(`deepseek-ai/${model}`),
  qubrid: (model) =>
    createOpenAI({
      apiKey: process.env.QUBRID_API_KEY,
      baseURL: process.env.QUBRID_BASE_URL ?? QUBRID_BASE_URL,
    }).chat(model),
  openai: (model) => createOpenAI({ apiKey: process.env.OPENAI_API_KEY }).chat(model),
  anthropic: (model) => createAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY })(model),
  gemini: (model) => createGoogleGenerativeAI({ apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY })(model),
  "openai-compatible": (model) =>
    createOpenAI({
      apiKey: process.env.LLM_API_KEY ?? "not-required",
      baseURL: process.env.LLM_BASE_URL ?? "http://localhost:11434/v1",
    }).chat(model),
};

export const SUPPORTED_PROVIDERS = Object.keys(PROVIDERS) as ProviderId[];

const isProvider = (value: string): value is ProviderId => value in PROVIDERS;

export const parseModelRef = (value: string): ModelRef => {
  const separator = value.indexOf(":");
  if (separator <= 0 || separator === value.length - 1) {
    throw new Error(`Model "${value}" must look like provider:model, for example deepseek-ai:DeepSeek-V4-Flash`);
  }
  const provider = value.slice(0, separator);
  if (!isProvider(provider)) {
    throw new Error(`Unknown model provider "${provider}". Use one of: ${SUPPORTED_PROVIDERS.join(", ")}`);
  }
  return { provider, model: value.slice(separator + 1), id: value };
};

const cache = new Map<string, LanguageModel>();

export const resolveModel = (ref: ModelRef): LanguageModel => {
  const cached = cache.get(ref.id);
  if (cached) return cached;
  const model = PROVIDERS[ref.provider](ref.model);
  cache.set(ref.id, model);
  return model;
};
