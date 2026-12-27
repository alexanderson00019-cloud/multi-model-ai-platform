import { z } from "zod";
import { db } from "@/server/db";
import { route } from "@/server/http";

const query = z.object({ olderThanDays: z.coerce.number().int().min(0).max(365) });

export const DELETE = route<Record<string, never>, z.ZodUndefined, typeof query>(
  { access: "admin", query },
  async ({ query }) => {
    const { count } = await db.errorLog.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - query.olderThanDays * 86_400_000) } },
    });
    return { deleted: count };
  },
);
