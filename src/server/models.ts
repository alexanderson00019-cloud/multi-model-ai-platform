import "server-only";
import type { AiModel, Provider } from "@/generated/prisma/client";
import { AppError } from "@/lib/errors";
import { PROVIDERS, PROVIDER_IDS, type ProviderId } from "@/lib/providers";
import type { ModelInfo } from "@/lib/types";
import { db } from "./db";
import { platformKey } from "./keys";
import { getPlatformSettings } from "./settings";

export type ModelWithProvider = AiModel & { provider: Provider };

/** Providers this user can actually reach: enabled, and with a key from somewhere. */
async function reachableProviders(userId: string): Promise<Map<ProviderId, "platform" | "own">> {
  const [settings, providers, ownKeys] = await Promise.all([
    getPlatformSettings(),
    db.provider.findMany({ where: { enabled: true }, select: { id: true } }),
    db.apiCredential.findMany({ where: { userId }, select: { provider: true } }),
  ]);
  const own = new Set(settings.allowOwnKeys ? ownKeys.map((key) => key.provider) : []);
  const result = new Map<ProviderId, "platform" | "own">();
  for (const { id } of providers) {
    if (own.has(id)) result.set(id, "own");
    else if (platformKey(id)) result.set(id, "platform");
  }
  return result;
}

export async function listModelsFor(userId: string): Promise<ModelInfo[]> {
  const [reachable, models] = await Promise.all([
    reachableProviders(userId),
    db.aiModel.findMany({
      where: { enabled: true, provider: { enabled: true } },
      orderBy: [{ sortOrder: "asc" }, { displayName: "asc" }],
    }),
  ]);
  return models
    .filter((model) => reachable.has(model.providerId))
    .sort((a, b) => PROVIDER_IDS.indexOf(a.providerId) - PROVIDER_IDS.indexOf(b.providerId))
    .map((model) => ({
      id: model.id,
      provider: model.providerId,
      name: model.displayName,
      description: model.description,
      supportsVision: model.supportsVision,
      efforts: model.efforts,
      defaultEffort: model.defaultEffort,
      contextWindow: model.contextWindow,
      inputPrice: Number(model.inputPrice),
      outputPrice: Number(model.outputPrice),
      keySource: reachable.get(model.providerId)!,
    }));
}

export async function requireModel(modelId: string): Promise<ModelWithProvider> {
  const model = await db.aiModel.findUnique({ where: { id: modelId }, include: { provider: true } });
  if (!model) throw new AppError("model_missing", 404, "That model is no longer available. Choose another one.");
  if (!model.provider.enabled) {
    throw new AppError("provider_disabled", 409, `${PROVIDERS[model.providerId].name} is turned off on this site.`);
  }
  if (!model.enabled) throw new AppError("model_disabled", 409, `${model.displayName} is turned off on this site.`);
  return model;
}

/** Ignores a level the model does not accept, for example after switching models. */
export function resolveEffort(model: AiModel, requested: string | null | undefined): string | null {
  if (requested && model.efforts.includes(requested)) return requested;
  return model.defaultEffort && model.efforts.includes(model.defaultEffort) ? model.defaultEffort : null;
}
