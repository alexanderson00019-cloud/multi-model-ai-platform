import "server-only";
import { PROVIDER_IDS, type ProviderId } from "@/lib/providers";
import type { VoiceAgentId } from "@/lib/voice-agents";
import { db } from "./db";

export interface PublicModel {
  id: string;
  name: string;
  description: string;
  supportsVision: boolean;
  contextWindow: number;
  inputPrice: number;
  outputPrice: number;
}

/** What the public pages may say about the models that are switched on, by provider. */
export async function publicModels(): Promise<{ provider: ProviderId; models: PublicModel[] }[]> {
  const models = await db.aiModel.findMany({
    where: { enabled: true, provider: { enabled: true } },
    orderBy: [{ sortOrder: "asc" }, { displayName: "asc" }],
  });
  return PROVIDER_IDS.map((provider) => ({
    provider,
    models: models
      .filter((model) => model.providerId === provider)
      .map((model) => ({
        id: model.id,
        name: model.displayName,
        description: model.description,
        supportsVision: model.supportsVision,
        contextWindow: model.contextWindow,
        inputPrice: Number(model.inputPrice),
        outputPrice: Number(model.outputPrice),
      })),
  })).filter((group) => group.models.length);
}

/** The voice agents that are switched on. An agent's address is public: every caller's browser needs it. */
export function voiceLines(): Partial<Record<VoiceAgentId, string>> {
  const configured: [VoiceAgentId, string | undefined][] = [
    ["guide", process.env.ELEVENLABS_GUIDE_AGENT_ID],
    ["clinic", process.env.ELEVENLABS_CLINIC_AGENT_ID],
  ];
  return Object.fromEntries(
    configured.flatMap(([id, value]) => (value && /^agent_\w+$/.test(value.trim()) ? [[id, value.trim()]] : [])),
  );
}
