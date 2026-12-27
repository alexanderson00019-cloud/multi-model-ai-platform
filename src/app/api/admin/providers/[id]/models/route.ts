import { z } from "zod";
import { AppError, notFound } from "@/lib/errors";
import { PROVIDERS, PROVIDER_IDS } from "@/lib/providers";
import { toProviderError } from "@/server/ai/errors";
import { adapterFor } from "@/server/ai/registry";
import { route } from "@/server/http";
import { platformKey } from "@/server/keys";
import { recordError } from "@/server/log";

type Params = { id: string };

/** Asks the provider which models the platform key can use. Also the connection test. */
export const GET = route<Params>({ access: "admin", perMinute: 20 }, async ({ params, user }) => {
  const parsed = z.enum(PROVIDER_IDS).safeParse(params.id);
  if (!parsed.success) throw notFound("That provider");
  const id = parsed.data;
  const apiKey = platformKey(id);
  if (!apiKey) throw new AppError("no_key", 409, `${PROVIDERS[id].envVar} is not set on the server.`);
  const started = Date.now();
  try {
    const models = await adapterFor(id).listModels(apiKey, AbortSignal.timeout(15_000));
    return { models, latencyMs: Date.now() - started };
  } catch (error) {
    const failure = toProviderError(id, error, false);
    await recordError({
      source: "provider",
      provider: id,
      code: failure.code,
      status: failure.upstreamStatus,
      message: failure.detail,
      secret: apiKey,
      userId: user.id,
    });
    throw new AppError(
      failure.code,
      502,
      `Connection failed (${failure.code.replace("provider_", "").replace("_", " ")}). See Errors for details.`,
    );
  }
});
