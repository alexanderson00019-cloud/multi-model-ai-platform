import { AppError, notFound } from "@/lib/errors";
import { db } from "@/server/db";
import { route } from "@/server/http";

type Params = { id: string };

export const GET = route<Params>({ perMinute: 300 }, async ({ user, params }) => {
  const attachment = await db.attachment.findFirst({
    where: { id: params.id, userId: user.id },
    include: { blob: true },
  });
  if (!attachment?.blob) throw notFound("That file");
  const disposition = attachment.kind === "image" ? "inline" : "attachment";
  return new Response(new Uint8Array(attachment.blob.data), {
    headers: {
      "Content-Type": attachment.mimeType === "text/plain" ? "text/plain; charset=utf-8" : attachment.mimeType,
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(attachment.filename)}`,
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  });
});

/** Only for files that have not been sent yet. */
export const DELETE = route<Params>({}, async ({ user, params }) => {
  const { count } = await db.attachment.deleteMany({
    where: { id: params.id, userId: user.id, messages: { none: {} }, comparisons: { none: {} } },
  });
  if (!count) throw new AppError("in_use", 409, "That file is part of a conversation.");
});
