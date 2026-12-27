import "server-only";
import type { Conversation, Prisma, User } from "@/generated/prisma/client";
import { normalizeOptions, type AssistantId } from "@/lib/assistants";
import { AppError, notFound } from "@/lib/errors";
import { pathTo } from "@/lib/tree";
import type { ChatEvent } from "@/lib/types";
import { complete, generate } from "./ai/generate";
import { TITLE_PROMPT } from "./ai/system-prompt";
import { contextBudget, measureContext, prepareContext } from "./context";
import { db } from "./db";
import { toMessageInfo } from "./dto";
import { resolveKey } from "./keys";
import { enforceGenerationLimits } from "./limits";
import { recordError } from "./log";
import { requireModel, resolveEffort } from "./models";
import { getPlatformSettings } from "./settings";

export interface SendInput {
  action: "send";
  conversationId: string | null;
  /** The message this one follows. Editing sends the edited message's parent. */
  parentId: string | null;
  content: string;
  attachmentIds: string[];
  modelId: string;
  effort: string | null;
  /** Only read when a new conversation is created. */
  assistant?: AssistantId;
  assistantOptions?: Record<string, string>;
  systemPrompt?: string;
}

export interface RegenerateInput {
  action: "regenerate";
  conversationId: string;
  /** The assistant message to write another version of. */
  messageId: string;
  modelId: string;
  effort: string | null;
}

const withAttachments = { attachments: { orderBy: { createdAt: "asc" } } } satisfies Prisma.MessageInclude;

function firstLine(text: string, fallback: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  if (!line) return fallback;
  return line.length > 60 ? `${line.slice(0, 57).trimEnd()}…` : line;
}

/**
 * Validates the request and stores the question and an empty reply. Returns a
 * job that writes the reply; it does not depend on the browser staying open.
 */
export async function startReply(user: User, input: SendInput | RegenerateInput) {
  const settings = await getPlatformSettings();
  const model = await requireModel(input.modelId);
  const key = await resolveKey(user.id, model.providerId, settings);

  const existing = input.conversationId
    ? await db.conversation.findFirst({ where: { id: input.conversationId, userId: user.id } })
    : null;
  if (input.conversationId && !existing) throw notFound("That conversation");

  let parentId: string | null;
  let attachments: Awaited<ReturnType<typeof ownedAttachments>> = [];

  if (input.action === "regenerate") {
    const target = await db.message.findFirst({
      where: { id: input.messageId, conversationId: existing!.id, role: "assistant" },
      include: { parent: { include: withAttachments } },
    });
    if (!target?.parent) throw notFound("That message");
    parentId = target.parent.id;
    attachments = target.parent.attachments;
  } else {
    parentId = input.parentId;
    if (parentId) {
      const parent = existing && (await db.message.findFirst({ where: { id: parentId, conversationId: existing.id } }));
      if (!parent) throw notFound("The message you replied to");
      if (parent.role !== "assistant") throw new AppError("invalid_input", 400, "A message must follow a reply.");
    }
    if (input.attachmentIds.length > settings.maxFilesPerMessage) {
      throw new AppError("too_many_files", 400, `Attach at most ${settings.maxFilesPerMessage} files per message.`);
    }
    attachments = await ownedAttachments(user.id, input.attachmentIds);
    if (!input.content.trim() && !attachments.length)
      throw new AppError("invalid_input", 400, "Write a message first.");
  }

  if (!model.supportsVision && attachments.some((file) => file.kind === "image")) {
    throw new AppError("no_vision", 400, `${model.displayName} cannot read images. Choose a model marked with an eye.`);
  }

  await enforceGenerationLimits(user, settings, key);
  const effort = resolveEffort(model, input.effort);

  const saved = await db.$transaction(async (tx) => {
    const now = new Date();
    let conversation = existing;
    if (!conversation) {
      const send = input as SendInput;
      const assistant = send.assistant ?? "general";
      conversation = await tx.conversation.create({
        data: {
          userId: user.id,
          title: firstLine(send.content, attachments[0]?.filename ?? "New chat"),
          assistant,
          assistantOptions: normalizeOptions(assistant, send.assistantOptions),
          systemPrompt: send.systemPrompt ?? "",
        },
      });
    }

    let question = null;
    if (input.action === "send") {
      question = await tx.message.create({
        data: {
          conversationId: conversation.id,
          parentId,
          role: "user",
          content: input.content,
          createdAt: now,
          updatedAt: now,
          attachments: { connect: attachments.map((file) => ({ id: file.id })) },
        },
        include: withAttachments,
      });
      await tx.attachment.updateMany({
        where: { id: { in: attachments.map((file) => file.id) }, conversationId: null },
        data: { conversationId: conversation.id },
      });
    }

    const replyTime = new Date(now.getTime() + 1);
    const reply = await tx.message.create({
      data: {
        conversationId: conversation.id,
        parentId: question?.id ?? parentId,
        role: "assistant",
        status: "streaming",
        provider: model.providerId,
        modelName: model.displayName,
        createdAt: replyTime,
        updatedAt: replyTime,
      },
    });
    conversation = await tx.conversation.update({
      where: { id: conversation.id },
      data: { modelId: model.id, effort: input.effort, activeLeafId: reply.id, updatedAt: now },
    });
    return { conversation, question, reply };
  });

  const start: ChatEvent = {
    type: "start",
    conversationId: saved.conversation.id,
    title: saved.conversation.title,
    userMessage: saved.question && toMessageInfo(saved.question),
    assistantMessage: toMessageInfo(saved.reply),
  };

  const run = async (send: (event: ChatEvent) => void) => {
    send(start);
    try {
      await writeReply(saved.conversation, saved.reply.id, saved.reply.parentId!, send);
    } catch (error) {
      const text = error instanceof AppError ? error.message : "Something went wrong on our side. Please try again.";
      if (!(error instanceof AppError)) {
        await recordError({ source: "server", code: "reply_failed", message: String(error), userId: user.id });
      }
      await db.message
        .updateMany({ where: { id: saved.reply.id }, data: { status: "failed", error: text, updatedAt: new Date() } })
        .catch(() => undefined);
      send({ type: "error", code: "server_error", message: text });
    }
  };

  async function writeReply(
    conversation: Conversation,
    replyId: string,
    questionId: string,
    send: (event: ChatEvent) => void,
  ) {
    const [messages, preferences] = await Promise.all([
      db.message.findMany({ where: { conversationId: conversation.id }, include: withAttachments }),
      db.userSettings.findUnique({ where: { userId: user.id } }),
    ]);
    const path = pathTo(messages, questionId);

    // Summarising can take a while, so show that the reply is alive meanwhile.
    const heartbeat = setInterval(() => {
      db.message.updateMany({ where: { id: replyId }, data: { updatedAt: new Date() } }).catch(() => undefined);
    }, 5_000);
    const context = await prepareContext({
      user,
      conversation,
      path,
      model,
      key,
      settings,
      customInstructions: preferences?.customInstructions ?? "",
      summarizeOverflow: preferences?.summarizeOverflow ?? true,
    }).finally(() => clearInterval(heartbeat));
    if (context.notice) send({ type: "notice", text: context.notice });

    const result = await generate({
      userId: user.id,
      feature: "chat",
      model,
      key,
      system: context.system,
      turns: context.turns,
      effort,
      jobId: replyId,
      onEvent: send,
      checkpoint: async (progress) => {
        const [row] = await db.message.updateManyAndReturn({
          where: { id: replyId },
          data: { ...progress, updatedAt: new Date() },
          select: { cancelRequested: true },
        });
        // No row: the conversation was deleted, so there is nothing left to write.
        return row?.cancelRequested ?? true;
      },
    });

    const notice = [context.notice, result.notice].filter(Boolean).join(" ") || null;
    if (result.notice && notice) send({ type: "notice", text: notice });

    await db.message.updateMany({
      where: { id: replyId },
      data: {
        content: result.content,
        reasoning: result.reasoning,
        status: result.status,
        error: result.error?.message ?? null,
        notice,
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        costUsd: result.costUsd,
        latencyMs: result.latencyMs,
        updatedAt: new Date(),
      },
    });

    if (result.error) send({ type: "error", code: result.error.code, message: result.error.message });
    const fresh = await db.conversation.findUnique({
      where: { id: conversation.id },
      include: { messages: { include: withAttachments } },
    });
    send({
      type: "done",
      status: result.status,
      stats: {
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        costUsd: result.costUsd,
        latencyMs: result.latencyMs,
      },
      context: fresh
        ? measureContext(pathTo(fresh.messages, replyId), fresh, contextBudget(model, settings))
        : undefined,
    });

    const firstExchange = path.length === 1 && messages.length === 2;
    if (firstExchange && result.status === "complete" && fresh && !fresh.titleLocked) {
      const title = await complete({
        userId: user.id,
        feature: "title",
        model,
        key,
        system: TITLE_PROMPT,
        prompt: `User: ${path[0].content.slice(0, 2_000)}\n\nAssistant: ${result.content.slice(0, 1_000)}`,
        maxOutputTokens: 2_000,
      });
      const clean = title
        ?.replace(/^["'“”#*\s]+|["'“”.*\s]+$/g, "")
        .split("\n")[0]
        .slice(0, 80);
      if (clean) {
        const changed = await db.conversation.updateMany({
          where: { id: conversation.id, titleLocked: false },
          data: { title: clean },
        });
        if (changed.count) send({ type: "title", title: clean });
      }
    }
  }

  return { run };
}

export async function ownedAttachments(userId: string, ids: string[]) {
  const unique = [...new Set(ids)];
  if (!unique.length) return [];
  const found = await db.attachment.findMany({ where: { id: { in: unique }, userId }, orderBy: { createdAt: "asc" } });
  if (found.length !== unique.length) throw notFound("One of the attached files");
  return found;
}
