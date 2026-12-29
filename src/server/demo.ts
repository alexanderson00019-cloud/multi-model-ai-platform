import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { AppError } from "@/lib/errors";
import { exampleInstructions, findExample, type ExampleTurn } from "@/lib/examples";
import { PROVIDER_IDS, type ProviderId } from "@/lib/providers";
import type { ChatEvent } from "@/lib/types";
import { cancelGeneration, generate } from "./ai/generate";
import { db } from "./db";
import { clientAddressHeaders, env } from "./env";
import { platformKey } from "./keys";
import type { ModelWithProvider } from "./models";
import { consume, enforce } from "./rate-limit";
import { getPlatformSettings } from "./settings";

const DAY = 86_400;
const PER_MINUTE = 6;
const PER_VISITOR_AND_DAY = 30;
/** Covers thinking and answer, so one reply can never cost much. */
const MAX_OUTPUT_TOKENS = 900;

/** The cheapest model of every provider this site has a key for. */
async function demoModels(): Promise<ModelWithProvider[]> {
  const models = await db.aiModel.findMany({
    where: { enabled: true, provider: { enabled: true } },
    include: { provider: true },
    orderBy: [{ outputPrice: "asc" }, { sortOrder: "asc" }],
  });
  return PROVIDER_IDS.flatMap((id) => {
    const cheapest = platformKey(id) && models.find((model) => model.providerId === id);
    return cheapest ? [cheapest] : [];
  });
}

export interface DemoModel {
  provider: ProviderId;
  name: string;
}

/** Empty when the demos are switched off or no provider is set up. */
export async function listDemoModels(): Promise<DemoModel[]> {
  const settings = await getPlatformSettings();
  if (!settings.publicDemos) return [];
  return (await demoModels()).map((model) => ({ provider: model.providerId, name: model.displayName }));
}

/** Tells visitors apart without storing their address. */
function visitorId(request: Request): string {
  const address = clientAddressHeaders()
    .map((name) => request.headers.get(name)?.split(",")[0].trim())
    .find(Boolean);
  return createHmac("sha256", env().BETTER_AUTH_SECRET)
    .update(`demo:${address ?? "unknown"}`)
    .digest("base64url")
    .slice(0, 22);
}

export async function startDemo(
  request: Request,
  input: { example: string; provider: ProviderId; turns: ExampleTurn[] },
): Promise<{ run: (send: (event: ChatEvent) => void) => Promise<void> }> {
  const example = findExample(input.example);
  if (!example) throw new AppError("not_found", 404, "That example was not found.");
  const settings = await getPlatformSettings();
  if (!settings.publicDemos) {
    throw new AppError("demos_off", 403, "The live examples are switched off right now.");
  }
  const model = (await demoModels()).find((candidate) => candidate.providerId === input.provider);
  const apiKey = platformKey(input.provider);
  if (!model || !apiKey) throw new AppError("model_missing", 409, "That model is not available. Choose another one.");

  // One visitor's limits come first, so nobody can use up everyone's share alone.
  const visitor = visitorId(request);
  await enforce(`demo-minute:${visitor}`, PER_MINUTE, 60);
  await enforce(`demo-day:${visitor}`, PER_VISITOR_AND_DAY, DAY);
  const total = await consume("demo-day:everyone", settings.demoDailyLimit, DAY);
  if (!total.allowed) {
    throw new AppError(
      "demo_limit",
      429,
      "The live examples have reached today's limit. Create an account to keep going, or come back tomorrow.",
      total.retryAfterSeconds,
    );
  }

  const jobId = `demo-${randomUUID()}`;
  return {
    run: async (send) => {
      // Nothing is saved, so a reply nobody reads is not worth paying for.
      const onLeave = () => cancelGeneration(jobId);
      request.signal.addEventListener("abort", onLeave);
      try {
        const result = await generate({
          userId: null,
          feature: "demo",
          model,
          key: { apiKey, source: "platform" },
          system: exampleInstructions(example),
          turns: input.turns,
          effort: model.efforts[0] ?? null,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          jobId,
          onEvent: (event) => event.type === "text" && send(event),
        });
        if (result.error) send({ type: "error", code: result.error.code, message: result.error.message });
        const { usage, costUsd, latencyMs } = result;
        send({
          type: "done",
          status: result.status,
          stats: { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, costUsd, latencyMs },
        });
      } finally {
        request.signal.removeEventListener("abort", onLeave);
      }
    },
  };
}
