import "server-only";
import { z } from "zod";

const optional = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);

const schema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
  ENCRYPTION_KEY: z
    .string()
    .refine((v) => Buffer.from(v, "base64").length === 32, "ENCRYPTION_KEY must be 32 bytes, base64-encoded"),
  APP_URL: optional.pipe(z.url().optional()),
  OPENAI_API_KEY: optional,
  GEMINI_API_KEY: optional,
  DEEPSEEK_API_KEY: optional,
  OPENAI_BASE_URL: optional.pipe(z.url().optional()),
  GEMINI_BASE_URL: optional.pipe(z.url().optional()),
  DEEPSEEK_BASE_URL: optional.pipe(z.url().optional()),
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Validated on first use, so "next build" does not need production secrets. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    // Names and rules only: never echo the values.
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n- ${problems.join("\n- ")}`);
  }
  cached = parsed.data;
  return cached;
}

/** Public origin of this deployment. */
export function appUrl(): string {
  const configured = process.env.APP_URL?.trim();
  if (process.env.VERCEL_ENV === "preview") {
    const preview = process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;
    if (preview) return `https://${preview}`;
  }
  if (configured) return configured.replace(/\/+$/, "");
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (production) return `https://${production}`;
  // Set by Render, including the https:// in front.
  if (process.env.RENDER_EXTERNAL_URL) return process.env.RENDER_EXTERNAL_URL.replace(/\/+$/, "");
  return "http://localhost:3000";
}

/** True on a public host, where test-only switches must have no effect. */
export function isHosted(): boolean {
  return Boolean(process.env.VERCEL || process.env.RENDER);
}

/**
 * Headers that hold the visitor's address, for the limits on sign-in attempts.
 * Render adds to whatever X-Forwarded-For the visitor sent, so that one can be
 * forged there. Its edge always overwrites CF-Connecting-IP.
 */
export function clientAddressHeaders(): string[] {
  return process.env.RENDER ? ["cf-connecting-ip"] : ["x-forwarded-for"];
}

export function googleSignInConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}
