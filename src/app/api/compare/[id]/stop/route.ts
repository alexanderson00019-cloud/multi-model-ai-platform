import { cancelGeneration } from "@/server/ai/generate";
import { db } from "@/server/db";
import { route } from "@/server/http";

type Params = { id: string };

export const POST = route<Params>({}, async ({ user, params }) => {
  const entries = await db.comparisonEntry.updateManyAndReturn({
    where: { comparisonId: params.id, status: "streaming", comparison: { userId: user.id } },
    data: { cancelRequested: true },
    select: { id: true },
  });
  entries.forEach((entry) => cancelGeneration(entry.id));
});
