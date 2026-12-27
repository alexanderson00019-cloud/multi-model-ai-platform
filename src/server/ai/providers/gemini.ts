import { FinishReason, GoogleGenAI, type Content, type ThinkingLevel } from "@google/genai";
import type { ChatTurn, GenerateRequest, ProviderAdapter, StreamEvent, TokenUsage } from "../types";

function client(apiKey: string, options: { timeout?: number; attempts?: number } = {}) {
  return new GoogleGenAI({
    apiKey,
    // Without this the SDK may pick up Vertex settings from the environment.
    vertexai: false,
    httpOptions: {
      baseUrl: process.env.GEMINI_BASE_URL || undefined,
      timeout: options.timeout,
      retryOptions: options.attempts ? { attempts: options.attempts } : undefined,
    },
  });
}

function toContent(turn: ChatTurn): Content {
  return {
    role: turn.role === "assistant" ? "model" : "user",
    parts: [
      ...(turn.images ?? []).map((image) => ({ inlineData: { mimeType: image.mimeType, data: image.base64 } })),
      { text: turn.text },
    ],
  };
}

const FILTERED = new Set<FinishReason>([
  FinishReason.SAFETY,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.BLOCKLIST,
  FinishReason.SPII,
  FinishReason.RECITATION,
]);

async function* stream(request: GenerateRequest): AsyncGenerator<StreamEvent> {
  const chunks = await client(request.apiKey, {
    timeout: request.timeoutMs,
    attempts: request.maxRetries + 1,
  }).models.generateContentStream({
    model: request.model,
    contents: request.turns.map(toContent),
    config: {
      systemInstruction: request.system || undefined,
      maxOutputTokens: request.maxOutputTokens,
      temperature: request.temperature ?? undefined,
      abortSignal: request.signal,
      thinkingConfig: {
        includeThoughts: true,
        thinkingLevel: request.effort ? (request.effort.toUpperCase() as ThinkingLevel) : undefined,
      },
    },
  });

  // Every chunk repeats the running totals, so only the last one counts.
  let usage: TokenUsage | undefined;

  for await (const chunk of chunks) {
    const candidate = chunk.candidates?.[0];
    for (const part of candidate?.content?.parts ?? []) {
      if (part.text) yield { type: part.thought ? "reasoning" : "text", text: part.text };
    }
    if (candidate?.finishReason === FinishReason.MAX_TOKENS) yield { type: "finish", reason: "length" };
    if (chunk.promptFeedback?.blockReason || (candidate?.finishReason && FILTERED.has(candidate.finishReason))) {
      yield { type: "finish", reason: "filtered" };
    }
    if (chunk.usageMetadata) {
      const meta = chunk.usageMetadata;
      const reasoningTokens = meta.thoughtsTokenCount ?? 0;
      usage = {
        inputTokens: meta.promptTokenCount ?? 0,
        cachedTokens: meta.cachedContentTokenCount ?? 0,
        // Gemini counts thoughts separately but bills them as output.
        outputTokens: (meta.candidatesTokenCount ?? 0) + reasoningTokens,
        reasoningTokens,
      };
    }
  }
  if (usage) yield { type: "usage", usage };
}

const NOT_CHAT =
  /embedding|image|tts|audio|live|transcribe|robotics|aqa|veo|imagen|lyria|genie|omni|computer|research|banana|decision/;

export const geminiAdapter: ProviderAdapter = {
  id: "gemini",
  stream,
  async listModels(apiKey, signal) {
    const pager = await client(apiKey, { timeout: 15_000 }).models.list({
      config: { pageSize: 200, abortSignal: signal },
    });
    const names: string[] = [];
    for await (const model of pager) {
      const id = model.name?.replace(/^models\//, "");
      if (!id || NOT_CHAT.test(id)) continue;
      if (model.supportedActions && !model.supportedActions.includes("generateContent")) continue;
      names.push(id);
    }
    return names.sort();
  },
};
