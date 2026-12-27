import "server-only";
import { AppError } from "@/lib/errors";
import { PROVIDERS, type ProviderId } from "@/lib/providers";
import { decryptSecret, encryptSecret } from "./crypto";
import { db } from "./db";
import { env } from "./env";
import type { PlatformSettings } from "./settings";

export interface ResolvedKey {
  apiKey: string;
  source: "platform" | "own";
}

export function platformKey(provider: ProviderId): string | undefined {
  const config = env();
  return { openai: config.OPENAI_API_KEY, gemini: config.GEMINI_API_KEY, deepseek: config.DEEPSEEK_API_KEY }[provider];
}

/**
 * Catches a password typed into the key field before it is sent to anyone.
 * Gateways hand out keys of their own, so a custom endpoint accepts any shape.
 */
export function looksLikeKey(provider: ProviderId, value: string): boolean {
  const config = env();
  switch (provider) {
    case "openai":
      return Boolean(config.OPENAI_BASE_URL) || /^sk-[\w-]{20,}$/.test(value);
    case "deepseek":
      return Boolean(config.DEEPSEEK_BASE_URL) || /^sk-[\w-]{20,}$/.test(value);
    case "gemini":
      return Boolean(config.GEMINI_BASE_URL) || /^[\w.-]{30,}$/.test(value);
  }
}

const context = (userId: string, provider: ProviderId) => `api-key:${userId}:${provider}`;

/** The user's own key wins over the platform's. */
export async function resolveKey(
  userId: string,
  provider: ProviderId,
  settings: PlatformSettings,
): Promise<ResolvedKey> {
  if (settings.allowOwnKeys) {
    const saved = await db.apiCredential.findUnique({ where: { userId_provider: { userId, provider } } });
    if (saved) {
      try {
        return { apiKey: decryptSecret(saved.ciphertext, context(userId, provider)), source: "own" };
      } catch {
        throw new AppError(
          "key_unreadable",
          409,
          `Your saved ${PROVIDERS[provider].name} key can no longer be read. Enter it again in Settings → API keys.`,
        );
      }
    }
  }
  const apiKey = platformKey(provider);
  if (apiKey) return { apiKey, source: "platform" };
  throw new AppError(
    "no_key",
    409,
    settings.allowOwnKeys
      ? `${PROVIDERS[provider].name} is not set up on this site. Add your own key in Settings → API keys.`
      : `${PROVIDERS[provider].name} is not set up on this site.`,
  );
}

export async function saveKey(userId: string, provider: ProviderId, apiKey: string) {
  const data = { ciphertext: encryptSecret(apiKey, context(userId, provider)), hint: apiKey.slice(-4) };
  await db.apiCredential.upsert({
    where: { userId_provider: { userId, provider } },
    create: { userId, provider, ...data },
    update: data,
  });
}
