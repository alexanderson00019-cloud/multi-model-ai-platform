import "server-only";
import type { ComparisonEntry, User } from "@/generated/prisma/client";
import { AppError, notFound } from "@/lib/errors";
import type { ComparisonDetail, ComparisonEntryInfo, ChatEvent } from "@/lib/types";
import { generate } from "./ai/generate";
import { selectDocumentText } from "./ai/retrieval";
import { buildSystemPrompt } from "./ai/system-prompt";
import { ownedAttachments } from "./chat";
import { contextBudget, documentNotice, loadDocuments, loadImages } from "./context";
import { db } from "./db";
import { INTERRUPTED, isStale, toAttachmentInfo } from "./dto";
import { resolveKey } from "./keys";
import { enforceGenerationLimits } from "./limits";
import { recordError } from "./log";
import { requireModel, resolveEffort } from "./models";
import { getPlatformSettings } from "./settings";

export const MAX_COMPARED = 4;

export async function createComparison(
  user: User,
  input: { prompt: string; systemPrompt: string; modelIds: string[]; attachmentIds: string[] },
) {
  const settings = await getPlatformSettings();
  const models = await Promise.all([...new Set(input.modelIds)].map(requireModel));
  if (models.length < 2) throw new AppError("invalid_input", 400, "Choose at least two different models.");
  if (input.attachmentIds.length > settings.maxFilesPerMessage) {
    throw new AppError("too_many_files", 400, `Attach at most ${settings.maxFilesPerMessage} files.`);
  }
  const attachments = await ownedAttachments(user.id, input.attachmentIds);
  const blind = attachments.some((file) => file.kind === "image") && models.find((model) => !model.supportsVision);
  if (blind)
    throw new AppError("no_vision", 400, `${blind.displayName} cannot read images. Swap it for another model.`);
  await Promise.all(models.map((model) => resolveKey(user.id, model.providerId, settings)));

  const comparison = await db.comparison.create({
    data: {
      userId: user.id,
      prompt: input.prompt,
      systemPrompt: input.systemPrompt,
      attachments: { connect: attachments.map(({ id }) => ({ id })) },
      entries: {
        create: models.map((model, position) => ({
          position,
          modelId: model.id,
          provider: model.providerId,
          modelName: model.displayName,
        })),
      },
    },
  });
  return comparison.id;
}

function toEntryInfo(entry: ComparisonEntry): ComparisonEntryInfo {
  const stale = isStale(entry);
  return {
    id: entry.id,
    modelId: entry.modelId,
    provider: entry.provider,
    modelName: entry.modelName,
    content: entry.content,
    reasoning: entry.reasoning,
    status: stale ? "failed" : (entry.status ?? "idle"),
    error: stale ? INTERRUPTED : entry.error,
    notice: entry.notice,
    inputTokens: entry.inputTokens,
    outputTokens: entry.outputTokens,
    costUsd: entry.costUsd === null ? null : Number(entry.costUsd),
    latencyMs: entry.latencyMs,
  };
}

export async function getComparison(userId: string, id: string): Promise<ComparisonDetail> {
  const comparison = await db.comparison.findFirst({
    where: { id, userId },
    include: { entries: { orderBy: { position: "asc" } }, attachments: { orderBy: { createdAt: "asc" } } },
  });
  if (!comparison) throw notFound("That comparison");
  return {
    id: comparison.id,
    prompt: comparison.prompt,
    systemPrompt: comparison.systemPrompt,
    createdAt: comparison.createdAt.toISOString(),
    attachments: comparison.attachments.map(toAttachmentInfo),
    entries: comparison.entries.map(toEntryInfo),
  };
}

export async function listComparisons(userId: string) {
  const rows = await db.comparison.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      prompt: true,
      createdAt: true,
      entries: { orderBy: { position: "asc" }, select: { provider: true, modelName: true } },
    },
  });
  return rows.map((row) => ({ ...row, prompt: row.prompt.slice(0, 200), createdAt: row.createdAt.toISOString() }));
}

/** Each model streams through its own request, so a slow one never holds up the rest. */
export async function startEntry(user: User, comparisonId: string, entryId: string) {
  const entry = await db.comparisonEntry.findFirst({
    where: { id: entryId, comparisonId, comparison: { userId: user.id } },
    include: { comparison: { include: { attachments: true } } },
  });
  if (!entry) throw notFound("That comparison");
  if (!entry.modelId) throw new AppError("model_missing", 404, "That model is no longer available.");

  const settings = await getPlatformSettings();
  const model = await requireModel(entry.modelId);
  const key = await resolveKey(user.id, model.providerId, settings);
  await enforceGenerationLimits(user, settings, key);

  // Claiming the entry in one statement stops a double click from paying twice.
  const claimed = await db.comparisonEntry.updateMany({
    where: {
      id: entryId,
      OR: [{ status: null }, { status: { not: "streaming" } }, { updatedAt: { lt: new Date(Date.now() - 30_000) } }],
    },
    data: {
      status: "streaming",
      content: "",
      reasoning: "",
      error: null,
      notice: null,
      cancelRequested: false,
      updatedAt: new Date(),
    },
  });
  if (!claimed.count) throw new AppError("already_running", 409, "This model is already answering.");

  const write = async (send: (event: ChatEvent) => void) => {
    const { attachments, prompt, systemPrompt } = entry.comparison;
    const documents = await loadDocuments(attachments);
    const context = documents.length
      ? selectDocumentText(documents, prompt, Math.floor(contextBudget(model, settings) * 0.6))
      : null;
    const contextNotice = context && documentNotice(context);
    if (contextNotice) send({ type: "notice", text: contextNotice });

    const result = await generate({
      userId: user.id,
      feature: "compare",
      model,
      key,
      system: buildSystemPrompt({
        assistant: "general",
        options: {},
        conversationPrompt: systemPrompt,
        customInstructions: "",
        summary: null,
        hasDocuments: documents.length > 0,
      }),
      turns: [
        {
          role: "user",
          text: context ? `${context.text}\n\n${prompt}` : prompt,
          images: [...(await loadImages(attachments)).values()],
        },
      ],
      effort: resolveEffort(model, null),
      jobId: entryId,
      onEvent: send,
      checkpoint: async (progress) => {
        const [row] = await db.comparisonEntry.updateManyAndReturn({
          where: { id: entryId },
          data: { ...progress, updatedAt: new Date() },
          select: { cancelRequested: true },
        });
        return row?.cancelRequested ?? true;
      },
    });

    const notice = [contextNotice, result.notice].filter(Boolean).join(" ") || null;
    if (result.notice && notice) send({ type: "notice", text: notice });
    const stats = {
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      costUsd: result.costUsd,
      latencyMs: result.latencyMs,
    };
    await db.comparisonEntry.updateMany({
      where: { id: entryId },
      data: {
        ...stats,
        content: result.content,
        reasoning: result.reasoning,
        status: result.status,
        error: result.error?.message ?? null,
        notice,
        updatedAt: new Date(),
      },
    });
    if (result.error) send({ type: "error", code: result.error.code, message: result.error.message });
    send({ type: "done", status: result.status, stats });
  };

  return async (send: (event: ChatEvent) => void) => {
    try {
      await write(send);
    } catch (error) {
      const text = "Something went wrong on our side. Please try again.";
      await recordError({ source: "server", code: "compare_failed", message: String(error), userId: user.id });
      await db.comparisonEntry
        .updateMany({ where: { id: entryId }, data: { status: "failed", error: text, updatedAt: new Date() } })
        .catch(() => undefined);
      send({ type: "error", code: "server_error", message: text });
    }
  };
}

/** Opens a normal chat that starts from one model's answer. */
export async function continueInChat(user: User, comparisonId: string, entryId: string): Promise<string> {
  const entry = await db.comparisonEntry.findFirst({
    where: { id: entryId, comparisonId, comparison: { userId: user.id } },
    include: { comparison: { include: { attachments: true } } },
  });
  if (!entry?.content) throw notFound("That answer");
  const { prompt, systemPrompt, attachments } = entry.comparison;
  const files = attachments.map(({ id }) => ({ id }));

  return db.$transaction(async (tx) => {
    const conversation = await tx.conversation.create({
      data: {
        userId: user.id,
        title: prompt.replace(/\s+/g, " ").trim().slice(0, 60) || "Comparison",
        systemPrompt,
        modelId: entry.modelId,
      },
    });
    const question = await tx.message.create({
      data: { conversationId: conversation.id, role: "user", content: prompt, attachments: { connect: files } },
    });
    const answer = await tx.message.create({
      data: {
        conversationId: conversation.id,
        parentId: question.id,
        role: "assistant",
        content: entry.content,
        reasoning: entry.reasoning,
        provider: entry.provider,
        modelName: entry.modelName,
        inputTokens: entry.inputTokens,
        outputTokens: entry.outputTokens,
        costUsd: entry.costUsd,
        latencyMs: entry.latencyMs,
        createdAt: new Date(question.createdAt.getTime() + 1),
      },
    });
    await tx.conversation.update({ where: { id: conversation.id }, data: { activeLeafId: answer.id } });
    await tx.attachment.updateMany({
      where: { id: { in: files.map((file) => file.id) }, conversationId: null },
      data: { conversationId: conversation.id },
    });
    return conversation.id;
  });
}
