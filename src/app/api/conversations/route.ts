import { z } from "zod";
import { listConversations } from "@/server/conversations";
import { db } from "@/server/db";
import { route } from "@/server/http";

const query = z.object({ search: z.string().max(200).optional(), cursor: z.string().max(64).optional() });

export const GET = route({ query }, ({ user, query }) => listConversations(user.id, query));

/** Deletes every conversation the user has. */
export const DELETE = route({}, async ({ user }) => {
  const { count } = await db.conversation.deleteMany({ where: { userId: user.id } });
  return { deleted: count };
});
