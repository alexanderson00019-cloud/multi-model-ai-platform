import { z } from "zod";
import { normalizeOptions } from "@/lib/assistants";
import { notFound } from "@/lib/errors";
import { getConversation } from "@/server/conversations";
import { db } from "@/server/db";
import { route } from "@/server/http";

type Params = { id: string };

export const GET = route<Params>({}, ({ user, params }) => getConversation(user.id, params.id));

const patch = z
  .object({
    title: z.string().trim().min(1, "Enter a title").max(120),
    pinned: z.boolean(),
    systemPrompt: z.string().max(20_000),
    assistantOptions: z.record(z.string(), z.string()),
    activeLeafId: z.string().max(64),
    /** Null brings the earlier messages back into the context. */
    contextStartId: z.string().max(64).nullable(),
  })
  .partial();

export const PATCH = route<Params, typeof patch>({ body: patch }, async ({ user, params, body }) => {
  const conversation = await db.conversation.findFirst({ where: { id: params.id, userId: user.id } });
  if (!conversation) throw notFound("That conversation");

  for (const messageId of [body.activeLeafId, body.contextStartId]) {
    if (messageId && !(await db.message.count({ where: { id: messageId, conversationId: conversation.id } }))) {
      throw notFound("That message");
    }
  }
  await db.conversation.update({
    where: { id: conversation.id },
    data: {
      ...body,
      ...(body.title !== undefined && { titleLocked: true }),
      ...(body.assistantOptions && {
        assistantOptions: normalizeOptions(conversation.assistant, body.assistantOptions),
      }),
      // Clearing the context also clears what was remembered from before it.
      ...(body.contextStartId && { summary: null, summaryUpToId: null }),
    },
  });
});

export const DELETE = route<Params>({}, async ({ user, params }) => {
  const { count } = await db.conversation.deleteMany({ where: { id: params.id, userId: user.id } });
  if (!count) throw notFound("That conversation");
});
