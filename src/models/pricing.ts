import type { ModelCost } from "../kit/pricing";

export type { ModelCost } from "../kit/pricing";

const OFFICIAL_MODEL_COSTS: Readonly<Record<string, ModelCost>> = {
  "openai/gpt-oss-120b": { input: 0.15, cacheRead: 0.08, output: 0.6 },
  "deepseek-ai/deepseek-v4.1-flash-1017": { input: 0.3, cacheRead: 0.02, output: 0.6 },
  "deepseek-ai/deepseek-v4.1-flash-1214": { input: 0.3, cacheRead: 0.02, output: 0.6 },
  "deepseek-ai/deepseek-v4-pro-0813": { input: 1, cacheRead: 0.25, output: 2.5 },
  "moonshotai/kimi-k3.1-pro": { input: 2, cacheRead: 0.2, output: 10 },
  "zai-org/glm-5.3-flash": { input: 0.15, cacheRead: 0.03, output: 0.5 },
  "zai-org/glm-5.3": { input: 1, cacheRead: 0.3, output: 4 },
  "zai-org/glm-5.4": { input: 0.84, cacheRead: 0.154, output: 2.8 },
  "google/gemma-4-31b-it": { input: 0.2, cacheRead: 0.05, output: 0.5 },
  "qwen/qwen3.8-27b": { input: 0.4, cacheRead: 0.2, output: 3 },
  "meta/muse-spark-open": { input: 1.25, cacheRead: 0.15, output: 4.25 },
  "amazon-fmr/ergo": { input: 1, cacheRead: 0.03, output: 3 },
};

export function ampersandModelCost(id: string, discovered?: ModelCost): ModelCost | undefined {
  return discovered ?? OFFICIAL_MODEL_COSTS[id];
}

/**
 * Converts the per-million pricing from `GET /v1/models` into costs.
 * Ampersand Bridge reports rates already per 1M tokens as decimal strings
 * (e.g. `"input_per_1m": "0.15"` or `{ "prompt": "0.35" }`), so the
 * values pass through unchanged; no per-token scaling is applied.
 */
export function modelCostFromApi(value: unknown): ModelCost | undefined {
  const pricing = record(value);
  if (!pricing) return undefined;
  const input = nonNegativeNumber(pricing.prompt ?? pricing.input_per_1m ?? pricing.input);
  const output = nonNegativeNumber(pricing.completion ?? pricing.output_per_1m ?? pricing.output);
  if (input === undefined || output === undefined) return undefined;
  const cacheRead = nonNegativeNumber(pricing.cache_prompt);
  return {
    input,
    output,
    ...(cacheRead === undefined ? {} : { cacheRead }),
  };
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function nonNegativeNumber(value: unknown): number | undefined {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(number) && number >= 0 ? number : undefined;
}
