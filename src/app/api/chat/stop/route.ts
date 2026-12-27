import { z } from "zod";
import { notFound } from "@/lib/errors";
import { cancelGeneration } from "@/server/ai/generate";
import { db } from "@/server/db";
import { route } from "@/server/http";

export const POST = route({ body: z.object({ messageId: z.string().max(64) }) }, async ({ user, body }) => {
  const changed = await db.message.updateMany({
    where: { id: body.messageId, role: "assistant", conversation: { userId: user.id } },
    data: { cancelRequested: true },
  });
  if (!changed.count) throw notFound("That reply");
  cancelGeneration(body.messageId);
});
