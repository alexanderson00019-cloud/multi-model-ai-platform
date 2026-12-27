import { z } from "zod";
import { AppError } from "@/lib/errors";
import { db } from "@/server/db";
import { route } from "@/server/http";

const MAX_PROMPTS = 100;
const body = z.object({
  title: z.string().trim().min(1, "Enter a name").max(80),
  content: z.string().trim().min(1, "Write the prompt").max(20_000),
});

export const GET = route({}, async ({ user }) => ({
  prompts: await db.savedPrompt.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, content: true },
  }),
}));

export const POST = route({ body }, async ({ user, body }) => {
  if ((await db.savedPrompt.count({ where: { userId: user.id } })) >= MAX_PROMPTS) {
    throw new AppError("too_many", 409, `You can save up to ${MAX_PROMPTS} prompts.`);
  }
  return db.savedPrompt.create({
    data: { ...body, userId: user.id },
    select: { id: true, title: true, content: true },
  });
});
