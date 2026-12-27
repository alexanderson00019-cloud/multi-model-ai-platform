import { z } from "zod";
import { EFFORT_LEVELS, PROVIDER_IDS } from "@/lib/providers";

const price = z.number().min(0).max(100_000);

const fields = z.object({
  displayName: z.string().trim().min(1, "Enter a name").max(80),
  description: z.string().trim().max(300),
  enabled: z.boolean(),
  sortOrder: z.number().int().min(0).max(10_000),
  supportsVision: z.boolean(),
  efforts: z.array(z.enum(EFFORT_LEVELS as [string, ...string[]])).max(EFFORT_LEVELS.length),
  defaultEffort: z.string().max(16).nullable(),
  temperature: z.number().min(0).max(2).nullable(),
  contextWindow: z.number().int().min(1_000).max(20_000_000),
  maxOutputTokens: z.number().int().min(256).max(1_000_000),
  inputPrice: price,
  cachedInputPrice: price,
  outputPrice: price,
});

/** No defaults here: zod would fill them in and reset fields the admin did not touch. */
export const modelPatch = fields.partial();

export const newModel = fields.extend({
  providerId: z.enum(PROVIDER_IDS),
  apiName: z
    .string()
    .trim()
    .min(1, "Enter the model ID")
    .max(120)
    .regex(/^[A-Za-z0-9._:/-]+$/, "Use the exact ID from the provider"),
});
