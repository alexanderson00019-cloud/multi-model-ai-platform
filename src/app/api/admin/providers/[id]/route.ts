import { z } from "zod";
import { notFound } from "@/lib/errors";
import { PROVIDER_IDS } from "@/lib/providers";
import { db } from "@/server/db";
import { route } from "@/server/http";

type Params = { id: string };
const patch = z
  .object({
    enabled: z.boolean(),
    timeoutMs: z.number().int().min(10_000, "At least 10 seconds").max(270_000, "At most 270 seconds"),
    maxRetries: z.number().int().min(0).max(5),
  })
  .partial();

export const PATCH = route<Params, typeof patch>({ access: "admin", body: patch }, async ({ params, body }) => {
  const id = z.enum(PROVIDER_IDS).safeParse(params.id);
  if (!id.success) throw notFound("That provider");
  await db.provider.update({ where: { id: id.data }, data: body });
});
