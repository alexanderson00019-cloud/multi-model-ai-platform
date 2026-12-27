import "server-only";
import { AppError } from "@/lib/errors";
import { db } from "./db";

export interface RateLimitResult {
  allowed: boolean;
  used: number;
  retryAfterSeconds: number;
}

/**
 * Fixed-window counter in PostgreSQL. The upsert is a single atomic statement,
 * so the count is right across any number of server instances.
 */
export async function consume(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
  const windowMs = windowSeconds * 1000;
  const now = Date.now();
  const windowStart = new Date(Math.floor(now / windowMs) * windowMs);

  const bucket = await db.rateBucket.upsert({
    where: { key_windowStart: { key, windowStart } },
    create: { key, windowStart, count: 1 },
    update: { count: { increment: 1 } },
  });

  if (Math.random() < 0.01) {
    await db.rateBucket.deleteMany({ where: { windowStart: { lt: new Date(now - 2 * 86_400_000) } } });
  }

  return {
    allowed: bucket.count <= limit,
    used: bucket.count,
    retryAfterSeconds: Math.max(1, Math.ceil((windowStart.getTime() + windowMs - now) / 1000)),
  };
}

export async function enforce(key: string, limit: number, windowSeconds: number): Promise<void> {
  const result = await consume(key, limit, windowSeconds);
  if (!result.allowed) {
    throw new AppError(
      "rate_limited",
      429,
      `Too many requests. Try again in ${describeSeconds(result.retryAfterSeconds)}.`,
      result.retryAfterSeconds,
    );
  }
}

export function describeSeconds(seconds: number): string {
  if (seconds < 90) return `${seconds} second${seconds === 1 ? "" : "s"}`;
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 90) return `${minutes} minutes`;
  return `${Math.ceil(minutes / 60)} hours`;
}
