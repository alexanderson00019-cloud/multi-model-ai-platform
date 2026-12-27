import { z } from "zod";
import { AppError, notFound } from "@/lib/errors";
import { PROVIDERS, PROVIDER_IDS } from "@/lib/providers";
import { toProviderError } from "@/server/ai/errors";
import { adapterFor } from "@/server/ai/registry";
import { db } from "@/server/db";
import { route } from "@/server/http";
import { looksLikeKey, saveKey } from "@/server/keys";
import { getPlatformSettings } from "@/server/settings";

type Params = { provider: string };

const provider = (value: string) => {
  const parsed = z.enum(PROVIDER_IDS).safeParse(value);
  if (!parsed.success) throw notFound("That provider");
  return parsed.data;
};

const body = z.object({
  apiKey: z
    .string()
    .trim()
    .min(16, "That key looks too short")
    .max(300)
    .regex(/^[\x21-\x7e]+$/, "Keys contain no spaces"),
});

/** Checks the key with the provider, then stores it encrypted. It is never sent back. */
export const PUT = route<Params, typeof body>({ body, perMinute: 10 }, async ({ user, params, body }) => {
  const id = provider(params.provider);
  const settings = await getPlatformSettings();
  if (!settings.allowOwnKeys) throw new AppError("own_keys_off", 403, "Personal API keys are turned off on this site.");
  if (!looksLikeKey(id, body.apiKey)) {
    const { name, keyPage } = PROVIDERS[id];
    throw new AppError(
      "not_a_key",
      400,
      `This does not look like an API key, so it was not sent to ${name}. Do not enter your password here: create a key at ${new URL(keyPage).host}.`,
    );
  }
  try {
    await adapterFor(id).listModels(body.apiKey, AbortSignal.timeout(15_000));
  } catch (error) {
    const failure = toProviderError(id, error, true);
    throw new AppError(
      failure.code,
      400,
      failure.code === "provider_auth"
        ? `${PROVIDERS[id].name} did not accept this key. Check that you copied all of it.`
        : `The key was not saved because it could not be checked: ${failure.message}`,
    );
  }
  await saveKey(user.id, id, body.apiKey);
  return { hint: body.apiKey.slice(-4) };
});

export const DELETE = route<Params>({}, async ({ user, params }) => {
  await db.apiCredential.deleteMany({ where: { userId: user.id, provider: provider(params.provider) } });
});
