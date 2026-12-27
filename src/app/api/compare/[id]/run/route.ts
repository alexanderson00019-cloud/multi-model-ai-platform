import { after } from "next/server";
import { z } from "zod";
import { startEntry } from "@/server/compare";
import { route } from "@/server/http";
import { createEventStream } from "@/server/sse";

export const maxDuration = 300;

type Params = { id: string };
const body = z.object({ entryId: z.string().max(64) });

export const POST = route<Params, typeof body>({ body, perMinute: 60 }, async ({ user, params, body }) => {
  const run = await startEntry(user, params.id, body.entryId);
  const stream = createEventStream();
  after(run(stream.send).finally(stream.close));
  return stream.response();
});
