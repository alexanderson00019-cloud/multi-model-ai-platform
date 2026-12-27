import type { TokenUsage } from "./types";

interface Prices {
  inputPrice: unknown;
  cachedInputPrice: unknown;
  outputPrice: unknown;
}

/** Prices are US dollars per million tokens. Reasoning tokens bill as output. */
export function costOf(usage: TokenUsage, prices: Prices): number {
  const cached = Math.min(usage.cachedTokens, usage.inputTokens);
  return (
    ((usage.inputTokens - cached) * Number(prices.inputPrice) +
      cached * Number(prices.cachedInputPrice) +
      usage.outputTokens * Number(prices.outputPrice)) /
    1_000_000
  );
}
