import "server-only";
import type { User } from "@/generated/prisma/client";
import { AppError } from "@/lib/errors";
import { db } from "./db";
import type { ResolvedKey } from "./keys";
import { consume, enforce } from "./rate-limit";
import type { PlatformSettings } from "./settings";

const DAY = 86_400;
const MAX_PARALLEL = 4;

export function startOfMonth(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export function limitsFor(user: User, settings: PlatformSettings) {
  return {
    daily: user.dailyMessageLimit ?? settings.dailyMessageLimit,
    monthlyTokens: user.monthlyTokenLimit ?? settings.monthlyTokenLimit,
  };
}

export async function tokensThisMonth(userId: string): Promise<number> {
  const sum = await db.usageRecord.aggregate({
    where: { userId, keySource: "platform", createdAt: { gte: startOfMonth() } },
    _sum: { inputTokens: true, outputTokens: true },
  });
  return (sum._sum.inputTokens ?? 0) + (sum._sum.outputTokens ?? 0);
}

export async function messagesToday(userId: string): Promise<number> {
  const windowStart = new Date(Math.floor(Date.now() / (DAY * 1000)) * DAY * 1000);
  const bucket = await db.rateBucket.findUnique({
    where: { key_windowStart: { key: `daily:${userId}`, windowStart } },
  });
  return bucket?.count ?? 0;
}

/**
 * Called before each reply. The per-minute and parallel limits protect the
 * server and always apply; the daily and monthly ones protect the platform's
 * bill, so they are skipped when the user pays with their own key.
 */
export async function enforceGenerationLimits(user: User, settings: PlatformSettings, key: ResolvedKey) {
  await enforce(`generate:${user.id}`, settings.messagesPerMinute, 60);

  const alive = { gt: new Date(Date.now() - 30_000) };
  const [chats, comparisons] = await Promise.all([
    db.message.count({ where: { status: "streaming", updatedAt: alive, conversation: { userId: user.id } } }),
    db.comparisonEntry.count({ where: { status: "streaming", updatedAt: alive, comparison: { userId: user.id } } }),
  ]);
  if (chats + comparisons >= MAX_PARALLEL) {
    throw new AppError(
      "too_many_parallel",
      429,
      `Only ${MAX_PARALLEL} replies can run at once. Wait for one to finish.`,
      5,
    );
  }

  if (key.source === "own") return;
  const limits = limitsFor(user, settings);

  if (limits.monthlyTokens > 0 && (await tokensThisMonth(user.id)) >= limits.monthlyTokens) {
    throw new AppError(
      "monthly_limit",
      429,
      `You have used this month's ${limits.monthlyTokens.toLocaleString("en-US")} tokens. The limit resets on the 1st${
        settings.allowOwnKeys ? ", or add your own API key in Settings to continue" : ""
      }.`,
    );
  }
  if (limits.daily > 0) {
    const result = await consume(`daily:${user.id}`, limits.daily, DAY);
    if (!result.allowed) {
      throw new AppError(
        "daily_limit",
        429,
        `You have reached today's limit of ${limits.daily} messages. It resets at midnight UTC.`,
        result.retryAfterSeconds,
      );
    }
  }
}
