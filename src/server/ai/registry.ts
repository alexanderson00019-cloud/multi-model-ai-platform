import "server-only";
import type { ProviderId } from "@/lib/providers";
import { deepseekAdapter } from "./providers/deepseek";
import { geminiAdapter } from "./providers/gemini";
import { openaiAdapter } from "./providers/openai";
import type { ProviderAdapter } from "./types";

/** To add a provider: write an adapter, list it here, and extend the ProviderId enum. */
const ADAPTERS: Record<ProviderId, ProviderAdapter> = {
  openai: openaiAdapter,
  gemini: geminiAdapter,
  deepseek: deepseekAdapter,
};

export const adapterFor = (provider: ProviderId) => ADAPTERS[provider];
