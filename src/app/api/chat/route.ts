import { after } from "next/server";
import { z } from "zod";
import { ASSISTANT_IDS } from "@/lib/assistants";
import { startReply } from "@/server/chat";
import { route } from "@/server/http";
import { createEventStream } from "@/server/sse";

export const maxDuration = 300;

const id = z.string().min(1).max(64);
const shared = { modelId: id, effort: z.string().max(16).nullable().default(null) };

const body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("send"),
    conversationId: id.nullable().default(null),
    parentId: id.nullable().default(null),
    content: z
      .string()
      .max(200_000, "That message is too long. Attach it as a text file instead.")
      .transform((text) => text.trimEnd()),
    attachmentIds: z.array(id).max(20).default([]),
    assistant: z.enum(ASSISTANT_IDS).optional(),
    assistantOptions: z.record(z.string(), z.string()).optional(),
    systemPrompt: z.string().max(20_000).optional(),
    ...shared,
  }),
  z.object({ action: z.literal("regenerate"), conversationId: id, messageId: id, ...shared }),
]);

export const POST = route({ body, perMinute: 60 }, async ({ user, body }) => {
  const reply = await startReply(user, body);
  const stream = createEventStream();
  // after() keeps the work alive if the browser disconnects, so the answer is
  // still saved. Stopping goes through /api/chat/stop.
  after(reply.run(stream.send).finally(stream.close));
  return stream.response();
});
