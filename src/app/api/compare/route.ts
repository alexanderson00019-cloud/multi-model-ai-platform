import { z } from "zod";
import { createComparison, listComparisons, MAX_COMPARED } from "@/server/compare";
import { route } from "@/server/http";

const body = z.object({
  prompt: z.string().trim().min(1, "Write a prompt first").max(100_000),
  systemPrompt: z.string().max(20_000).default(""),
  modelIds: z
    .array(z.string().max(64))
    .min(2, "Choose at least two models")
    .max(MAX_COMPARED, `Compare up to ${MAX_COMPARED} models`),
  attachmentIds: z.array(z.string().max(64)).max(20).default([]),
});

export const GET = route({}, async ({ user }) => ({ comparisons: await listComparisons(user.id) }));
export const POST = route({ body, perMinute: 20 }, async ({ user, body }) => ({
  id: await createComparison(user, body),
}));
