import "server-only";
import type { ProviderId } from "@/generated/prisma/enums";
import { db } from "./db";
import { redact } from "./redact";

interface ErrorEntry {
  source: "provider" | "upload" | "auth" | "server";
  code: string;
  message: string;
  status?: number;
  userId?: string | null;
  provider?: ProviderId;
  modelName?: string;
}

/** Stores a redacted error for the admin dashboard. Never throws. */
export async function recordError(entry: ErrorEntry): Promise<void> {
  const message = redact(entry.message);
  console.error(`[${entry.source}] ${entry.code}${entry.provider ? ` ${entry.provider}` : ""}: ${message}`);
  try {
    await db.errorLog.create({ data: { ...entry, message } });
  } catch {
    console.error("[server] could not store the error above");
  }
}
