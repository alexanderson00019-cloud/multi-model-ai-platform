import { notFound } from "@/lib/errors";
import { getComparison } from "@/server/compare";
import { db } from "@/server/db";
import { route } from "@/server/http";

type Params = { id: string };

export const GET = route<Params>({}, ({ user, params }) => getComparison(user.id, params.id));

export const DELETE = route<Params>({}, async ({ user, params }) => {
  const comparison = await db.comparison.findFirst({ where: { id: params.id, userId: user.id } });
  if (!comparison) throw notFound("That comparison");
  await db.$transaction([
    // Files also used in a chat belong to that chat and stay.
    db.attachment.deleteMany({
      where: {
        userId: user.id,
        conversationId: null,
        comparisons: { some: { id: comparison.id }, every: { id: comparison.id } },
      },
    }),
    db.comparison.delete({ where: { id: comparison.id } }),
  ]);
});
