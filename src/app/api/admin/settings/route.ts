import { z } from "zod";
import { db } from "@/server/db";
import { route } from "@/server/http";

const patch = z
  .object({
    registrationOpen: z.boolean(),
    allowOwnKeys: z.boolean(),
    announcement: z.string().trim().max(300),
    messagesPerMinute: z.number().int().min(1).max(600),
    dailyMessageLimit: z.number().int().min(0).max(1_000_000),
    monthlyTokenLimit: z.number().int().min(0).max(2_000_000_000),
    maxUploadMb: z.number().int().min(1).max(20),
    maxFilesPerMessage: z.number().int().min(1).max(20),
    contextTokenBudget: z.number().int().min(4_000).max(250_000),
    publicDemos: z.boolean(),
    demoDailyLimit: z.number().int().min(1).max(10_000),
  })
  .partial();

export const PATCH = route({ access: "admin", body: patch }, async ({ body }) => {
  await db.platformSettings.upsert({ where: { id: 1 }, create: { id: 1, ...body }, update: body });
});
