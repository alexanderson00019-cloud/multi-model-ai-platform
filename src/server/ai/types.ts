import type { ProviderId } from "@/generated/prisma/enums";

export interface TurnImage {
  mimeType: string;
  base64: string;
}

export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
  images?: TurnImage[];
}

export interface GenerateRequest {
  apiKey: string;
  model: string;
  system: string;
  turns: ChatTurn[];
  maxOutputTokens: number;
  /** One of the model's configured levels, or null for the provider's default. */
  effort: string | null;
  /** Null when the model should not receive the parameter. */
  temperature: number | null;
  timeoutMs: number;
  maxRetries: number;
  signal: AbortSignal;
}

export interface TokenUsage {
  /** Includes cached tokens. */
  inputTokens: number;
  cachedTokens: number;
  /** Includes reasoning tokens. */
  outputTokens: number;
  reasoningTokens: number;
}

export type StreamEvent =
  | { type: "text"; text: string }
  | { type: "reasoning"; text: string }
  | { type: "usage"; usage: TokenUsage }
  | { type: "finish"; reason: "length" | "filtered" };

/** What every AI provider has to implement. Nothing else in the app knows their APIs. */
export interface ProviderAdapter {
  id: ProviderId;
  stream(request: GenerateRequest): AsyncIterable<StreamEvent>;
  /** Text model identifiers this key can use. Doubles as a cheap key check. */
  listModels(apiKey: string, signal: AbortSignal): Promise<string[]>;
}
