import "server-only";
import type { ConversationDetail, ConversationSummary } from "@/lib/types";
import { normalizeOptions } from "@/lib/assistants";
import { notFound } from "@/lib/errors";
import { pathTo } from "@/lib/tree";
import { contextBudget, measureContext } from "./context";
import { db } from "./db";
import { toMessageInfo } from "./dto";
import { getPlatformSettings } from "./settings";

const PAGE_SIZE = 40;

export async function listConversations(userId: string, options: { search?: string; cursor?: string } = {}) {
  const search = options.search?.trim();
  const rows = await db.conversation.findMany({
    where: {
      userId,
      ...(search && {
        OR: [
          { title: { contains: search, mode: "insensitive" } },
          { messages: { some: { content: { contains: search, mode: "insensitive" } } } },
        ],
      }),
    },
    select: { id: true, title: true, pinned: true, assistant: true, updatedAt: true },
    orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }, { id: "desc" }],
    take: PAGE_SIZE + 1,
    ...(options.cursor && { cursor: { id: options.cursor }, skip: 1 }),
  });
  const items: ConversationSummary[] = rows
    .slice(0, PAGE_SIZE)
    .map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() }));
  return { items, nextCursor: rows.length > PAGE_SIZE ? items.at(-1)!.id : null };
}

export async function getConversation(userId: string, id: string): Promise<ConversationDetail> {
  const [conversation, settings] = await Promise.all([
    db.conversation.findFirst({
      where: { id, userId },
      include: {
        model: true,
        messages: { orderBy: { createdAt: "asc" }, include: { attachments: { orderBy: { createdAt: "asc" } } } },
      },
    }),
    getPlatformSettings(),
  ]);
  if (!conversation) throw notFound("That conversation");
  return {
    id: conversation.id,
    title: conversation.title,
    pinned: conversation.pinned,
    assistant: conversation.assistant,
    updatedAt: conversation.updatedAt.toISOString(),
    modelId: conversation.modelId,
    effort: conversation.effort,
    assistantOptions: normalizeOptions(conversation.assistant, conversation.assistantOptions),
    systemPrompt: conversation.systemPrompt,
    activeLeafId: conversation.activeLeafId,
    contextStartId: conversation.contextStartId,
    context: measureContext(
      pathTo(conversation.messages, conversation.activeLeafId),
      conversation,
      contextBudget(conversation.model, settings),
    ),
    messages: conversation.messages.map(toMessageInfo),
  };
}
