import "server-only";
import type { Attachment, Message } from "@/generated/prisma/client";
import type { AttachmentInfo, MessageInfo } from "@/lib/types";

export function toAttachmentInfo(attachment: Attachment): AttachmentInfo {
  const { id, kind, filename, mimeType, size, pageCount, textLength } = attachment;
  return { id, kind, filename, mimeType, size, pageCount, textLength };
}

/** A reply whose server went away keeps "streaming" forever, so judge it by its heartbeat. */
export const STALE_AFTER_MS = 30_000;
export const isStale = (row: { status: string | null; updatedAt: Date }) =>
  row.status === "streaming" && Date.now() - row.updatedAt.getTime() > STALE_AFTER_MS;

export const INTERRUPTED = "This reply was interrupted. Try again.";

export function toMessageInfo(message: Message & { attachments?: Attachment[] }): MessageInfo {
  const stale = isStale(message);
  return {
    id: message.id,
    parentId: message.parentId,
    role: message.role,
    content: message.content,
    reasoning: message.reasoning,
    status: stale ? "failed" : message.status,
    error: stale ? INTERRUPTED : message.status === "failed" ? (message.error ?? INTERRUPTED) : null,
    notice: message.notice,
    provider: message.provider,
    modelName: message.modelName,
    inputTokens: message.inputTokens,
    outputTokens: message.outputTokens,
    costUsd: message.costUsd === null ? null : Number(message.costUsd),
    latencyMs: message.latencyMs,
    createdAt: message.createdAt.toISOString(),
    attachments: (message.attachments ?? []).map(toAttachmentInfo),
  };
}
