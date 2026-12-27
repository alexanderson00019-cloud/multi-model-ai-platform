import { z } from "zod";
import { continueInChat } from "@/server/compare";
import { route } from "@/server/http";

type Params = { id: string };
const body = z.object({ entryId: z.string().max(64) });

export const POST = route<Params, typeof body>({ body }, async ({ user, params, body }) => ({
  conversationId: await continueInChat(user, params.id, body.entryId),
}));
