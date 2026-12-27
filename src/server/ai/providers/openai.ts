import OpenAI from "openai";
import type { EasyInputMessage } from "openai/resources/responses/responses";
import type { ReasoningEffort } from "openai/resources/shared";
import type { ChatTurn, GenerateRequest, ProviderAdapter, StreamEvent } from "../types";

function client(apiKey: string, options: { timeout?: number; maxRetries?: number } = {}) {
  return new OpenAI({ apiKey, baseURL: process.env.OPENAI_BASE_URL || undefined, ...options });
}

function toInput(turn: ChatTurn): EasyInputMessage {
  if (turn.role === "assistant" || !turn.images?.length) return { role: turn.role, content: turn.text };
  return {
    role: "user",
    content: [
      ...turn.images.map((image) => ({
        type: "input_image" as const,
        detail: "auto" as const,
        image_url: `data:${image.mimeType};base64,${image.base64}`,
      })),
      { type: "input_text" as const, text: turn.text },
    ],
  };
}

/** Responses API. Conversations live in our database, so nothing is stored at OpenAI. */
async function* stream(request: GenerateRequest): AsyncGenerator<StreamEvent> {
  const events = await client(request.apiKey, {
    timeout: request.timeoutMs,
    maxRetries: request.maxRetries,
  }).responses.create(
    {
      model: request.model,
      instructions: request.system || undefined,
      input: request.turns.map(toInput),
      max_output_tokens: request.maxOutputTokens,
      reasoning: request.effort ? { effort: request.effort as ReasoningEffort } : undefined,
      temperature: request.temperature ?? undefined,
      store: false,
      stream: true,
    },
    { signal: request.signal },
  );

  for await (const event of events) {
    switch (event.type) {
      case "response.output_text.delta":
      case "response.refusal.delta":
        yield { type: "text", text: event.delta };
        break;
      case "response.reasoning_summary_text.delta":
        yield { type: "reasoning", text: event.delta };
        break;
      case "response.completed":
      case "response.incomplete": {
        const { usage, incomplete_details: incomplete } = event.response;
        if (usage) {
          yield {
            type: "usage",
            usage: {
              inputTokens: usage.input_tokens,
              cachedTokens: usage.input_tokens_details?.cached_tokens ?? 0,
              outputTokens: usage.output_tokens,
              reasoningTokens: usage.output_tokens_details?.reasoning_tokens ?? 0,
            },
          };
        }
        if (incomplete?.reason === "max_output_tokens") yield { type: "finish", reason: "length" };
        if (incomplete?.reason === "content_filter") yield { type: "finish", reason: "filtered" };
        break;
      }
      case "response.failed":
        throw Object.assign(new Error(event.response.error?.message ?? "The response failed"), {
          code: event.response.error?.code,
        });
      case "error":
        throw Object.assign(new Error(event.message), { code: event.code });
    }
  }
}

const NOT_CHAT =
  /audio|realtime|image|transcribe|tts|whisper|embedding|moderation|dall-e|sora|search|instruct|live|codex|babbage|davinci/;

export const openaiAdapter: ProviderAdapter = {
  id: "openai",
  stream,
  async listModels(apiKey, signal) {
    const page = await client(apiKey, { timeout: 15_000, maxRetries: 0 }).models.list({ signal });
    return page.data
      .map((model) => model.id)
      .filter((id) => /^(gpt-|o\d|chat)/.test(id) && !NOT_CHAT.test(id))
      .sort();
  },
};
