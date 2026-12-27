import "server-only";
import { db } from "./db";

/** The single settings row, created with its defaults on first use. */
export async function getPlatformSettings() {
  const existing = await db.platformSettings.findUnique({ where: { id: 1 } });
  return existing ?? db.platformSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
}

export type PlatformSettings = Awaited<ReturnType<typeof getPlatformSettings>>;
