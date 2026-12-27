import { AppError } from "@/lib/errors";
import { formatBytes } from "@/lib/uploads";
import { db } from "@/server/db";
import { toAttachmentInfo } from "@/server/dto";
import { extractDocument, inspectFile, safeFilename } from "@/server/files";
import { route } from "@/server/http";
import { recordError } from "@/server/log";
import { getPlatformSettings } from "@/server/settings";

export const maxDuration = 60;

const STORAGE_PER_USER = 200 * 1024 * 1024;

export const POST = route({ perMinute: 30 }, async ({ request, user }) => {
  const settings = await getPlatformSettings();
  const maxBytes = settings.maxUploadMb * 1024 * 1024;
  const tooLarge = () => new AppError("too_large", 413, `Files can be at most ${settings.maxUploadMb} MB.`);

  // Refuse before reading the body; allow a little for the multipart wrapper.
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes + 10_000) throw tooLarge();

  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    throw new AppError("bad_request", 400, "The upload was incomplete. Try again.");
  }
  if (!(file instanceof File)) throw new AppError("bad_request", 400, "Choose a file to upload.");
  if (file.size > maxBytes) throw tooLarge();
  if (file.size === 0) throw new AppError("no_text", 422, "This file is empty.");

  // Uploads that were never sent with a message are removed after a day.
  await db.attachment.deleteMany({
    where: {
      userId: user.id,
      conversationId: null,
      comparisons: { none: {} },
      createdAt: { lt: new Date(Date.now() - 86_400_000) },
    },
  });
  const stored = await db.attachment.aggregate({ where: { userId: user.id }, _sum: { size: true } });
  if ((stored._sum.size ?? 0) + file.size > STORAGE_PER_USER) {
    throw new AppError(
      "storage_full",
      413,
      `Your files use the whole ${formatBytes(STORAGE_PER_USER)} allowance. Delete some conversations with attachments first.`,
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const { kind, mimeType } = inspectFile(bytes, file.name);
  let document = null;
  if (kind === "document") {
    try {
      document = await extractDocument(bytes, mimeType);
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      await recordError({ source: "upload", code: error.code, message: error.message, userId: user.id });
      throw error;
    }
  }

  const attachment = await db.attachment.create({
    data: {
      userId: user.id,
      kind,
      filename: safeFilename(file.name),
      mimeType,
      size: file.size,
      pageCount: document?.pageCount,
      textLength: document?.textLength ?? 0,
      blob: { create: { data: bytes } },
      chunks: document ? { createMany: { data: document.chunks } } : undefined,
    },
  });
  return toAttachmentInfo(attachment);
});
