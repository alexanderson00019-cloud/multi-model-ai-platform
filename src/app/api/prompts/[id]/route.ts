import { z } from "zod";
import { notFound } from "@/lib/errors";
import { db } from "@/server/db";
import { route } from "@/server/http";

type Params = { id: string };
const body = z.object({
  title: z.string().trim().min(1, "Enter a name").max(80),
  content: z.string().trim().min(1, "Write the prompt").max(20_000),
});

export const PATCH = route<Params, typeof body>({ body }, async ({ user, params, body }) => {
  const { count } = await db.savedPrompt.updateMany({ where: { id: params.id, userId: user.id }, data: body });
  if (!count) throw notFound("That prompt");
});

export const DELETE = route<Params>({}, async ({ user, params }) => {
  const { count } = await db.savedPrompt.deleteMany({ where: { id: params.id, userId: user.id } });
  if (!count) throw notFound("That prompt");
});
