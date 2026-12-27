import { z } from "zod";
import { db } from "@/server/db";
import { route } from "@/server/http";
import { requireModel } from "@/server/models";

const patch = z
  .object({
    name: z.string().trim().min(1, "Enter your name").max(80),
    customInstructions: z.string().max(4_000, "Keep instructions under 4,000 characters"),
    defaultModelId: z.string().max(64).nullable(),
    enterToSend: z.boolean(),
    summarizeOverflow: z.boolean(),
  })
  .partial();

export const PATCH = route({ body: patch }, async ({ user, body }) => {
  const { name, ...settings } = body;
  if (settings.defaultModelId) await requireModel(settings.defaultModelId);
  if (name !== undefined) await db.user.update({ where: { id: user.id }, data: { name } });
  if (Object.keys(settings).length) {
    await db.userSettings.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...settings },
      update: settings,
    });
  }
});
