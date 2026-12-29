import "server-only";
import type { KeySource, UsageFeature } from "@/generated/prisma/enums";
import type { MessageStatus } from "@/lib/types";
import { db } from "../db";
import type { ResolvedKey } from "../keys";
import { recordError } from "../log";
import type { ModelWithProvider } from "../models";
import { costOf } from "./cost";
import { ProviderError, toProviderError } from "./errors";
import { adapterFor } from "./registry";
import { estimateTokens, IMAGE_TOKENS } from "./tokens";
import type { ChatTurn, StreamEvent, TokenUsage } from "./types";

/** Stay inside the 300 s function limit, with time left to save. */
const MAX_GENERATION_MS = 280_000;
const CHECKPOINT_MS = 900;

interface GenerateOptions {
  /** Null for the public demos. */
  userId: string | null;
  feature: UsageFeature;
  model: ModelWithProvider;
  key: ResolvedKey;
  system: string;
  turns: ChatTurn[];
  effort: string | null;
  maxOutputTokens?: number;
  /** Identifies the reply for cancelGeneration(). */
  jobId?: string;
  onEvent?: (event: Extract<StreamEvent, { type: "text" | "reasoning" }>) => void;
  /** Saves progress. Return true to stop: the user asked for it, maybe from another server instance. */
  checkpoint?: (progress: { content: string; reasoning: string }) => Promise<boolean>;
}

export interface GenerationResult {
  status: Exclude<MessageStatus, "streaming">;
  content: string;
  reasoning: string;
  notice: string | null;
  error: ProviderError | null;
  usage: TokenUsage;
  costUsd: number;
  latencyMs: number;
}

const running = new Map<string, AbortController>();

/** Stops a reply at once if it runs in this process; checkpoints cover the rest. */
export function cancelGeneration(jobId: string) {
  running.get(jobId)?.abort("cancelled");
}

/**
 * Runs one model call to the end and records its usage. It never throws for
 * provider failures: they come back in the result, with whatever text arrived.
 */
export async function generate(options: GenerateOptions): Promise<GenerationResult> {
  const { model, key } = options;
  const started = Date.now();
  const controller = new AbortController();
  if (options.jobId) running.set(options.jobId, controller);

  let content = "";
  let reasoning = "";
  let usage: TokenUsage | null = null;
  let finish: "length" | "filtered" | null = null;
  let failure: ProviderError | null = null;

  // "Silence" is the time without any output, so long answers are not cut off.
  let silence: NodeJS.Timeout | undefined;
  const resetSilence = () => {
    clearTimeout(silence);
    silence = setTimeout(() => controller.abort("silence"), model.provider.timeoutMs);
  };
  const deadline = setTimeout(() => controller.abort("deadline"), MAX_GENERATION_MS);

  let saving = false;
  const checkpoints = setInterval(async () => {
    if (saving || !options.checkpoint) return;
    saving = true;
    try {
      if (await options.checkpoint({ content, reasoning })) controller.abort("cancelled");
    } catch {
      // A missed checkpoint is not fatal; the final save still runs.
    } finally {
      saving = false;
    }
  }, CHECKPOINT_MS);

  try {
    resetSilence();
    const stream = adapterFor(model.providerId).stream({
      apiKey: key.apiKey,
      model: model.apiName,
      system: options.system,
      turns: options.turns,
      maxOutputTokens: Math.min(options.maxOutputTokens ?? model.maxOutputTokens, model.maxOutputTokens),
      effort: options.effort,
      temperature: model.temperature,
      timeoutMs: model.provider.timeoutMs,
      maxRetries: model.provider.maxRetries,
      signal: controller.signal,
    });
    for await (const event of stream) {
      resetSilence();
      if (event.type === "text") {
        content += event.text;
        options.onEvent?.(event);
      } else if (event.type === "reasoning") {
        reasoning += event.text;
        options.onEvent?.(event);
      } else if (event.type === "usage") {
        usage = event.usage;
      } else {
        finish = event.reason;
      }
      if (controller.signal.aborted) break;
    }
  } catch (error) {
    if (!controller.signal.aborted) failure = toProviderError(model.providerId, error, key.source === "own");
  } finally {
    clearTimeout(silence);
    clearTimeout(deadline);
    clearInterval(checkpoints);
    if (options.jobId) running.delete(options.jobId);
  }

  const abortReason = controller.signal.aborted ? controller.signal.reason : null;
  if (abortReason === "silence") {
    failure = new ProviderError(
      model.providerId,
      "provider_timeout",
      undefined,
      `No output for ${model.provider.timeoutMs} ms`,
      key.source === "own",
    );
  } else if (!failure && !abortReason && finish === "filtered" && !content) {
    failure = new ProviderError(
      model.providerId,
      "provider_filtered",
      undefined,
      "Blocked by the content filter",
      key.source === "own",
    );
  } else if (!failure && !abortReason && !content && finish !== "length") {
    failure = new ProviderError(
      model.providerId,
      "provider_unknown",
      undefined,
      "The provider sent an empty reply",
      key.source === "own",
    );
  }

  const latencyMs = Date.now() - started;
  const status = failure ? "failed" : abortReason ? "stopped" : "complete";
  const notice =
    abortReason === "deadline"
      ? "Stopped at the time limit for one reply. Ask the model to continue."
      : finish === "length"
        ? "This reply reached the length limit. Ask the model to continue."
        : finish === "filtered" && content
          ? "The provider's content filter cut this reply short."
          : null;

  const reported = usage !== null;
  const produced = Boolean(content || reasoning);
  usage ??= produced || abortReason ? estimateUsage(options, content, reasoning) : emptyUsage();
  const costUsd = costOf(usage, model);

  await Promise.all([
    db.usageRecord
      .create({
        data: {
          userId: options.userId,
          provider: model.providerId,
          modelName: model.displayName,
          feature: options.feature,
          keySource: key.source as KeySource,
          ...usage,
          costUsd,
          estimated: !reported && (produced || Boolean(abortReason)),
          succeeded: !failure,
          latencyMs,
        },
      })
      .catch((error: unknown) => recordError({ source: "server", code: "usage_not_saved", message: String(error) })),
    failure &&
      recordError({
        source: "provider",
        provider: model.providerId,
        modelName: model.displayName,
        code: failure.code,
        status: failure.upstreamStatus,
        message: failure.detail,
        secret: key.apiKey,
        userId: options.userId,
      }),
  ]);

  return { status, content, reasoning, notice, error: failure, usage, costUsd, latencyMs };
}

const emptyUsage = (): TokenUsage => ({ inputTokens: 0, cachedTokens: 0, outputTokens: 0, reasoningTokens: 0 });

function estimateUsage(options: GenerateOptions, content: string, reasoning: string): TokenUsage {
  const images = options.turns.reduce((sum, turn) => sum + (turn.images?.length ?? 0), 0);
  const reasoningTokens = estimateTokens(reasoning);
  return {
    inputTokens:
      estimateTokens(options.system) +
      options.turns.reduce((sum, turn) => sum + estimateTokens(turn.text), 0) +
      images * IMAGE_TOKENS,
    cachedTokens: 0,
    outputTokens: estimateTokens(content) + reasoningTokens,
    reasoningTokens,
  };
}

/** A short background call (titles, summaries) at the lowest thinking level. Null if it fails. */
export async function complete(
  options: Pick<GenerateOptions, "userId" | "feature" | "model" | "key" | "system"> & {
    prompt: string;
    maxOutputTokens: number;
  },
): Promise<string | null> {
  const { prompt, ...rest } = options;
  const result = await generate({
    ...rest,
    turns: [{ role: "user", text: prompt }],
    effort: options.model.efforts[0] ?? null,
  });
  return result.status === "complete" && result.content.trim() ? result.content.trim() : null;
}
