import { after } from "next/server";
import { z } from "zod";
import { DEMO_MAX_MESSAGE, DEMO_MAX_TURNS } from "@/lib/examples";
import { PROVIDER_IDS } from "@/lib/providers";
import { startDemo } from "@/server/demo";
import { publicRoute } from "@/server/http";
import { createEventStream } from "@/server/sse";

export const maxDuration = 120;

const body = z.object({
  example: z.string().min(1).max(64),
  provider: z.enum(PROVIDER_IDS),
  turns: z
    .array(
      z.discriminatedUnion("role", [
        z.object({
          role: z.literal("user"),
          text: z.string().trim().min(1, "Write a message first.").max(DEMO_MAX_MESSAGE, "That message is too long."),
        }),
        z.object({ role: z.literal("assistant"), text: z.string().min(1).max(8_000) }),
      ]),
    )
    .min(1)
    .max(DEMO_MAX_TURNS, "This demo conversation is full. Start again to continue.")
    .refine(
      (turns) => turns.length % 2 === 1 && turns.every((turn, i) => turn.role === (i % 2 ? "assistant" : "user")),
      "Messages must alternate and end with yours.",
    ),
});

/** The example chatbots on the public site. Stateless: the page sends the whole conversation. */
export const POST = publicRoute({ body }, async ({ request, body }) => {
  const reply = await startDemo(request, body);
  const stream = createEventStream();
  after(reply.run(stream.send).finally(stream.close));
  return stream.response();
});
