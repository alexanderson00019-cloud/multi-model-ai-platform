import "server-only";
import type { Attachment, Conversation, Message, User } from "@/generated/prisma/client";
import { normalizeOptions } from "@/lib/assistants";
import { buildContext, type ContextMessage } from "./ai/context";
import { complete } from "./ai/generate";
import { selectDocumentText, type SourceDocument } from "./ai/retrieval";
import { buildSystemPrompt, SUMMARY_PROMPT } from "./ai/system-prompt";
import { estimateTokens } from "./ai/tokens";
import type { ChatTurn, TurnImage } from "./ai/types";
import { db } from "./db";
import type { ResolvedKey } from "./keys";
import type { ModelWithProvider } from "./models";
import type { PlatformSettings } from "./settings";

export type PathMessage = Message & { attachments: Attachment[] };

/** Documents may use at most this share of the context budget. */
const DOCUMENT_SHARE = 0.6;
const MAX_IMAGES = 8;

export function contextBudget(
  model: { contextWindow: number; maxOutputTokens: number } | null,
  settings: PlatformSettings,
) {
  if (!model) return settings.contextTokenBudget;
  return Math.max(2_000, Math.min(settings.contextTokenBudget, model.contextWindow - model.maxOutputTokens));
}

/** Messages after the point where the user cleared the context. */
export function afterContextStart<T extends { id: string }>(path: T[], contextStartId: string | null): T[] {
  const index = contextStartId ? path.findIndex((message) => message.id === contextStartId) : -1;
  return path.slice(index + 1);
}

/** For the context meter: cheap, and close to what will be sent. */
export function measureContext(path: PathMessage[], conversation: Conversation, budget: number) {
  let live = afterContextStart(path, conversation.contextStartId);
  let used = 0;
  const covered = live.findIndex((message) => message.id === conversation.summaryUpToId);
  if (covered >= 0 && conversation.summary) {
    used += estimateTokens(conversation.summary);
    live = live.slice(covered + 1);
  }
  const documents = new Map<string, number>();
  for (const message of live) {
    used += estimateTokens(message.content);
    for (const file of message.attachments) {
      if (file.kind === "document") documents.set(file.id, Math.ceil(file.textLength / 4));
    }
  }
  const documentTokens = [...documents.values()].reduce((sum, size) => sum + size, 0);
  used += Math.min(documentTokens, Math.floor(budget * DOCUMENT_SHARE));
  return { used: Math.min(used, budget), budget };
}

export async function loadDocuments(attachments: Attachment[]): Promise<SourceDocument[]> {
  const documents = [...new Map(attachments.filter((a) => a.kind === "document").map((a) => [a.id, a])).values()];
  if (!documents.length) return [];
  const chunks = await db.attachmentChunk.findMany({
    where: { attachmentId: { in: documents.map((d) => d.id) } },
    orderBy: { index: "asc" },
  });
  return documents.map((document) => ({
    id: document.id,
    filename: document.filename,
    pageCount: document.pageCount,
    chunks: chunks.filter((chunk) => chunk.attachmentId === document.id),
  }));
}

export async function loadImages(attachments: Attachment[]): Promise<Map<string, TurnImage>> {
  const ids = attachments.filter((a) => a.kind === "image").map((a) => a.id);
  if (!ids.length) return new Map();
  const blobs = await db.attachmentBlob.findMany({
    where: { attachmentId: { in: ids } },
    include: { attachment: true },
  });
  return new Map(
    blobs.map((blob) => [
      blob.attachmentId,
      { mimeType: blob.attachment.mimeType, base64: Buffer.from(blob.data).toString("base64") },
    ]),
  );
}

export function documentNotice(context: {
  complete: boolean;
  usedSections: number;
  totalSections: number;
}): string | null {
  if (context.complete) return null;
  return `The attached documents are too long to read whole. This answer used ${context.usedSections} of ${context.totalSections} sections.`;
}

interface PrepareInput {
  user: User;
  conversation: Conversation;
  /** Root to newest user message. */
  path: PathMessage[];
  model: ModelWithProvider;
  key: ResolvedKey;
  settings: PlatformSettings;
  customInstructions: string;
  summarizeOverflow: boolean;
}

/** Turns a stored conversation into exactly what the model will receive. */
export async function prepareContext(
  input: PrepareInput,
): Promise<{ system: string; turns: ChatTurn[]; notice: string | null }> {
  const { conversation, model, settings } = input;
  const notices: string[] = [];
  const budget = contextBudget(model, settings);

  let live = afterContextStart(input.path, conversation.contextStartId);
  const attachments = live.flatMap((message) => message.attachments);

  // The summary only applies if the messages it covers are on this branch.
  let summary: string | null = null;
  const covered = live.findIndex((message) => message.id === conversation.summaryUpToId);
  if (conversation.summary && covered >= 0 && covered < live.length - 1) {
    summary = conversation.summary;
    live = live.slice(covered + 1);
  }

  const question = live.at(-1)?.content ?? "";
  const previousQuestion = live.filter((message) => message.role === "user").at(-2)?.content ?? "";
  const documents = await loadDocuments(attachments);
  const documentContext = documents.length
    ? selectDocumentText(documents, `${question}\n${previousQuestion}`, Math.floor(budget * DOCUMENT_SHARE))
    : null;
  if (documentContext) {
    const notice = documentNotice(documentContext);
    if (notice) notices.push(notice);
  }

  const recentImages = live
    .flatMap((message) => message.attachments)
    .filter((a) => a.kind === "image")
    .slice(-MAX_IMAGES);
  const images = model.supportsVision ? await loadImages(recentImages) : new Map<string, TurnImage>();

  const messages: ContextMessage[] = live.map((message) => {
    const missing = message.attachments.filter((a) => a.kind === "image" && !images.has(a.id));
    const note = missing.map((a) => `[Image "${a.filename}" is not visible to you]`).join("\n");
    return {
      id: message.id,
      role: message.role,
      content: [note, message.content].filter(Boolean).join("\n"),
      images: message.attachments.flatMap((a) => images.get(a.id) ?? []),
    };
  });

  const makeSystem = (text: string | null) =>
    buildSystemPrompt({
      assistant: conversation.assistant,
      options: normalizeOptions(conversation.assistant, conversation.assistantOptions),
      conversationPrompt: conversation.systemPrompt,
      customInstructions: input.customInstructions,
      summary: text,
      hasDocuments: documents.length > 0,
    });

  const reserved = estimateTokens(makeSystem(summary)) + (documentContext ? estimateTokens(documentContext.text) : 0);
  const built = buildContext(messages, Math.max(1_000, budget - reserved));

  if (built.dropped.length) {
    const condensed = input.summarizeOverflow ? await condense(input, summary, built.dropped) : null;
    if (condensed) {
      summary = condensed;
      notices.push("Earlier messages were condensed into a summary to fit the context limit.");
    } else {
      notices.push("The oldest messages no longer fit the context limit and were left out.");
    }
  }

  const turns = built.turns;
  if (documentContext) {
    // Whole documents go first, where providers can cache them. Excerpts change
    // with every question, so they travel with the newest one.
    const target = documentContext.complete ? turns[0] : turns.at(-1);
    if (target) target.text = `${documentContext.text}\n\n${target.text}`;
  }
  return { system: makeSystem(summary), turns, notice: notices.join(" ") || null };
}

async function condense(
  input: PrepareInput,
  previous: string | null,
  dropped: ContextMessage[],
): Promise<string | null> {
  const transcript = dropped.map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`).join("\n\n");
  const text = await complete({
    userId: input.user.id,
    feature: "summary",
    model: input.model,
    key: input.key,
    system: SUMMARY_PROMPT,
    prompt: [previous && `Summary so far:\n${previous}`, `Transcript:\n${transcript}`].filter(Boolean).join("\n\n"),
    maxOutputTokens: 4_000,
  });
  if (!text) return null;
  await db.conversation.update({
    where: { id: input.conversation.id },
    data: { summary: text, summaryUpToId: dropped.at(-1)!.id },
  });
  return text;
}
