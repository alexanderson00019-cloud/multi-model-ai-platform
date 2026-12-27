import OpenAI from "openai";
import type {
  ChatCompletionChunk,
  ChatCompletionCreateParamsStreaming,
  ChatCompletionMessageParam,
} from "openai/resources/chat/completions";
import type { CompletionUsage } from "openai/resources/completions";
import type { ChatTurn, GenerateRequest, ProviderAdapter, StreamEvent } from "../types";

/** DeepSeek speaks the OpenAI Chat Completions format, plus the fields below. */
type DeepSeekParams = ChatCompletionCreateParamsStreaming & { thinking?: { type: "enabled" | "disabled" } };
type DeepSeekDelta = ChatCompletionChunk.Choice.Delta & { reasoning_content?: string | null };
type DeepSeekUsage = CompletionUsage & { prompt_cache_hit_tokens?: number };

function client(apiKey: string, options: { timeout?: number; maxRetries?: number } = {}) {
  return new OpenAI({ apiKey, baseURL: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com", ...options });
}

function toMessage(turn: ChatTurn): ChatCompletionMessageParam {
  if (turn.role === "assistant") return { role: "assistant", content: turn.text };
  if (!turn.images?.length) return { role: "user", content: turn.text };
  return {
    role: "user",
    content: [
      ...turn.images.map((image) => ({
        type: "image_url" as const,
        image_url: { url: `data:${image.mimeType};base64,${image.base64}` },
      })),
      { type: "text" as const, text: turn.text },
    ],
  };
}

function thinking(effort: string | null): Partial<DeepSeekParams> {
  if (!effort) return {};
  if (effort === "none") return { thinking: { type: "disabled" } };
  return {
    thinking: { type: "enabled" },
    reasoning_effort: effort as DeepSeekParams["reasoning_effort"],
  };
}

async function* stream(request: GenerateRequest): AsyncGenerator<StreamEvent> {
  const params: DeepSeekParams = {
    model: request.model,
    messages: [
      ...(request.system ? [{ role: "system" as const, content: request.system }] : []),
      ...request.turns.map(toMessage),
    ],
    max_tokens: request.maxOutputTokens,
    temperature: request.temperature ?? undefined,
    stream: true,
    stream_options: { include_usage: true },
    ...thinking(request.effort),
  };

  const chunks = await client(request.apiKey, {
    timeout: request.timeoutMs,
    maxRetries: request.maxRetries,
  }).chat.completions.create(params, { signal: request.signal });

  for await (const chunk of chunks) {
    const choice = chunk.choices[0];
    const delta = choice?.delta as DeepSeekDelta | undefined;
    if (delta?.reasoning_content) yield { type: "reasoning", text: delta.reasoning_content };
    if (delta?.content) yield { type: "text", text: delta.content };
    if (choice?.finish_reason === "length") yield { type: "finish", reason: "length" };
    if (choice?.finish_reason === "content_filter") yield { type: "finish", reason: "filtered" };
    if (choice && (choice.finish_reason as string) === "insufficient_system_resource") {
      throw Object.assign(new Error("DeepSeek interrupted the reply: insufficient system resource"), { status: 503 });
    }

    const usage = chunk.usage as DeepSeekUsage | null | undefined;
    if (usage) {
      yield {
        type: "usage",
        usage: {
          inputTokens: usage.prompt_tokens,
          cachedTokens: usage.prompt_cache_hit_tokens ?? usage.prompt_tokens_details?.cached_tokens ?? 0,
          outputTokens: usage.completion_tokens,
          reasoningTokens: usage.completion_tokens_details?.reasoning_tokens ?? 0,
        },
      };
    }
  }
}

export const deepseekAdapter: ProviderAdapter = {
  id: "deepseek",
  stream,
  async listModels(apiKey, signal) {
    const page = await client(apiKey, { timeout: 15_000, maxRetries: 0 }).models.list({ signal });
    return page.data.map((model) => model.id).sort();
  },
};
