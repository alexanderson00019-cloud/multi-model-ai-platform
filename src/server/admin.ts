import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { PROVIDERS, PROVIDER_IDS, type ProviderId } from "@/lib/providers";
import { db } from "./db";
import { appUrl, googleSignInConfigured } from "./env";
import { platformKey } from "./keys";
import { startOfMonth } from "./limits";

const DAY = 86_400_000;
export const RANGES = { "7": 7, "30": 30, "90": 90 } as const;
export const parseRange = (value: unknown): number => RANGES[value as keyof typeof RANGES] ?? 30;

const startOfRange = (days: number) => {
  const today = new Date();
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - (days - 1) * DAY);
};

export interface DailyUsage {
  day: string;
  openai: number;
  gemini: number;
  deepseek: number;
}

export async function usageReport(days: number, userId?: string) {
  const since = startOfRange(days);
  const where: Prisma.UsageRecordWhereInput = { createdAt: { gte: since }, ...(userId && { userId }) };

  const [totals, failed, byModel, rows, byUser] = await Promise.all([
    db.usageRecord.aggregate({ where, _sum: { inputTokens: true, outputTokens: true, costUsd: true }, _count: true }),
    db.usageRecord.count({ where: { ...where, succeeded: false } }),
    db.usageRecord.groupBy({
      by: ["provider", "modelName"],
      where,
      _sum: { inputTokens: true, outputTokens: true, costUsd: true },
      _avg: { latencyMs: true },
      _count: true,
      orderBy: { _sum: { costUsd: "desc" } },
      take: 20,
    }),
    db.$queryRaw<{ day: Date; provider: ProviderId; tokens: bigint }[]>`
      SELECT date_trunc('day', "createdAt") AS day, provider, SUM("inputTokens" + "outputTokens") AS tokens
      FROM "UsageRecord"
      WHERE "createdAt" >= ${since} AND (${userId ?? null}::text IS NULL OR "userId" = ${userId ?? null})
      GROUP BY 1, 2`,
    userId
      ? []
      : db.usageRecord.groupBy({
          by: ["userId"],
          where: { ...where, userId: { not: null } },
          _sum: { inputTokens: true, outputTokens: true, costUsd: true },
          _count: true,
          orderBy: { _sum: { costUsd: "desc" } },
          take: 10,
        }),
  ]);

  const daily = new Map<string, DailyUsage>();
  for (let i = 0; i < days; i++) {
    const day = new Date(since.getTime() + i * DAY).toISOString().slice(0, 10);
    daily.set(day, { day, openai: 0, gemini: 0, deepseek: 0 });
  }
  for (const row of rows) {
    const entry = daily.get(row.day.toISOString().slice(0, 10));
    if (entry) entry[row.provider] = Number(row.tokens);
  }

  const users = byUser.length
    ? await db.user.findMany({
        where: { id: { in: byUser.map((row) => row.userId!) } },
        select: { id: true, name: true, email: true },
      })
    : [];

  return {
    requests: totals._count,
    failed,
    inputTokens: totals._sum.inputTokens ?? 0,
    outputTokens: totals._sum.outputTokens ?? 0,
    costUsd: Number(totals._sum.costUsd ?? 0),
    daily: [...daily.values()],
    models: byModel.map((row) => ({
      provider: row.provider,
      modelName: row.modelName,
      requests: row._count,
      inputTokens: row._sum.inputTokens ?? 0,
      outputTokens: row._sum.outputTokens ?? 0,
      costUsd: Number(row._sum.costUsd ?? 0),
      averageSeconds: (row._avg.latencyMs ?? 0) / 1000,
    })),
    users: byUser.map((row) => {
      const user = users.find((candidate) => candidate.id === row.userId);
      return {
        id: row.userId!,
        name: user?.name ?? "Unknown",
        email: user?.email ?? "",
        requests: row._count,
        tokens: (row._sum.inputTokens ?? 0) + (row._sum.outputTokens ?? 0),
        costUsd: Number(row._sum.costUsd ?? 0),
      };
    }),
  };
}

export async function overview() {
  const day = new Date(Date.now() - DAY);
  const [users, newUsers, activeUsers, conversations, errors, recentErrors] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { createdAt: { gte: new Date(Date.now() - 7 * DAY) } } }),
    db.user.count({ where: { lastActiveAt: { gte: day } } }),
    db.conversation.count(),
    db.errorLog.count({ where: { createdAt: { gte: day } } }),
    db.errorLog.findMany({ orderBy: { createdAt: "desc" }, take: 5 }),
  ]);
  return { users, newUsers, activeUsers, conversations, errors, recentErrors };
}

export const USERS_PER_PAGE = 25;

export async function listUsers(options: { search: string; page: number }) {
  const where: Prisma.UserWhereInput = options.search
    ? {
        OR: [
          { email: { contains: options.search, mode: "insensitive" } },
          { name: { contains: options.search, mode: "insensitive" } },
        ],
      }
    : {};
  const [total, users] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (options.page - 1) * USERS_PER_PAGE,
      take: USERS_PER_PAGE,
      include: { accounts: { select: { providerId: true } }, _count: { select: { conversations: true } } },
    }),
  ]);
  const month = users.length
    ? await db.usageRecord.groupBy({
        by: ["userId"],
        where: { userId: { in: users.map((user) => user.id) }, createdAt: { gte: startOfMonth() } },
        _sum: { inputTokens: true, outputTokens: true, costUsd: true },
      })
    : [];
  return {
    total,
    pages: Math.max(1, Math.ceil(total / USERS_PER_PAGE)),
    // Fields are picked one by one so nothing sensitive can slip through.
    users: users.map((user) => {
      const usage = month.find((row) => row.userId === user.id)?._sum;
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        suspended: user.suspended,
        createdAt: user.createdAt.toISOString(),
        lastActiveAt: user.lastActiveAt?.toISOString() ?? null,
        dailyMessageLimit: user.dailyMessageLimit,
        monthlyTokenLimit: user.monthlyTokenLimit,
        hasPassword: user.accounts.some((account) => account.providerId === "credential"),
        conversations: user._count.conversations,
        monthTokens: (usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0),
        monthCost: Number(usage?.costUsd ?? 0),
      };
    }),
  };
}

export type AdminUser = Awaited<ReturnType<typeof listUsers>>["users"][number];

export async function listProviders() {
  const [providers, models] = await Promise.all([
    db.provider.findMany(),
    db.aiModel.findMany({ orderBy: [{ sortOrder: "asc" }, { displayName: "asc" }] }),
  ]);
  return PROVIDER_IDS.flatMap((id) => {
    const provider = providers.find((candidate) => candidate.id === id);
    if (!provider) return [];
    return {
      id,
      enabled: provider.enabled,
      timeoutMs: provider.timeoutMs,
      maxRetries: provider.maxRetries,
      /** Whether a key exists. The key itself never leaves the server. */
      hasKey: Boolean(platformKey(id)),
      models: models
        .filter((model) => model.providerId === id)
        .map((model) => ({
          id: model.id,
          providerId: model.providerId,
          apiName: model.apiName,
          displayName: model.displayName,
          description: model.description,
          enabled: model.enabled,
          sortOrder: model.sortOrder,
          supportsVision: model.supportsVision,
          efforts: model.efforts,
          defaultEffort: model.defaultEffort,
          temperature: model.temperature,
          contextWindow: model.contextWindow,
          maxOutputTokens: model.maxOutputTokens,
          inputPrice: Number(model.inputPrice),
          cachedInputPrice: Number(model.cachedInputPrice),
          outputPrice: Number(model.outputPrice),
        })),
    };
  });
}

export type AdminProvider = Awaited<ReturnType<typeof listProviders>>[number];
export type AdminModel = AdminProvider["models"][number];

export const ERRORS_PER_PAGE = 50;

export async function listErrors(options: { source: string; page: number }) {
  const sources = ["provider", "upload", "auth", "server"];
  const where: Prisma.ErrorLogWhereInput = sources.includes(options.source) ? { source: options.source } : {};
  const [total, errors] = await Promise.all([
    db.errorLog.count({ where }),
    db.errorLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (options.page - 1) * ERRORS_PER_PAGE,
      take: ERRORS_PER_PAGE,
      include: { user: { select: { email: true } } },
    }),
  ]);
  return { total, pages: Math.max(1, Math.ceil(total / ERRORS_PER_PAGE)), errors };
}

export type HealthStatus = "good" | "warning" | "critical";

export async function systemHealth() {
  const started = performance.now();
  let database: { ok: true; latencyMs: number; sizeMb: number; version: string } | { ok: false };
  try {
    const [row] = await db.$queryRaw<{ size: bigint; version: string }[]>`
      SELECT pg_database_size(current_database()) AS size, current_setting('server_version') AS version`;
    database = {
      ok: true,
      latencyMs: Math.round(performance.now() - started),
      sizeMb: Number(row.size) / 1024 / 1024,
      version: row.version.split(" ")[0],
    };
  } catch {
    database = { ok: false };
  }

  const hour = new Date(Date.now() - 3_600_000);
  const [providers, calls, failures, stuck] = await Promise.all([
    db.provider.findMany(),
    db.usageRecord.groupBy({
      by: ["provider"],
      where: { createdAt: { gte: hour } },
      _count: true,
      _avg: { latencyMs: true },
    }),
    db.usageRecord.groupBy({ by: ["provider"], where: { createdAt: { gte: hour }, succeeded: false }, _count: true }),
    db.message.count({
      where: { status: "streaming", updatedAt: { lt: new Date(Date.now() - 30_000), gte: new Date(Date.now() - DAY) } },
    }),
  ]);

  return {
    database,
    interruptedReplies: stuck,
    providers: PROVIDER_IDS.map((id) => {
      const enabled = providers.find((provider) => provider.id === id)?.enabled ?? false;
      const total = calls.find((row) => row.provider === id)?._count ?? 0;
      const failed = failures.find((row) => row.provider === id)?._count ?? 0;
      const hasKey = Boolean(platformKey(id));
      const failing = total >= 3 && failed / total > 0.2;
      const status: HealthStatus = !enabled || !hasKey ? "warning" : failing ? "critical" : "good";
      return {
        id,
        name: PROVIDERS[id].name,
        enabled,
        hasKey,
        total,
        failed,
        averageSeconds: (calls.find((row) => row.provider === id)?._avg.latencyMs ?? 0) / 1000,
        status,
      };
    }),
    configuration: {
      environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
      url: appUrl(),
      googleSignIn: googleSignInConfigured(),
      release: (process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.RENDER_GIT_COMMIT)?.slice(0, 7) ?? null,
      node: process.version,
      uptimeMinutes: Math.round(process.uptime() / 60),
      initialPasswordSet: Boolean(process.env.ADMIN_PASSWORD),
    },
  };
}
