"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/components/app/app-context";
import { api, ApiError, errorText, getJson, streamEvents } from "@/lib/api";
import type { AssistantId } from "@/lib/assistants";
import { newestLeafUnder, pathTo } from "@/lib/tree";
import type { AttachmentInfo, ChatEvent, ConversationDetail, MessageInfo } from "@/lib/types";

export interface DraftSettings {
  assistant: AssistantId;
  assistantOptions: Record<string, string>;
  systemPrompt: string;
}

interface SendOptions {
  content: string;
  attachments: AttachmentInfo[];
  modelId: string;
  effort: string | null;
  /** Leave out to continue from the last message. */
  parentId?: string | null;
  draft?: DraftSettings;
}

const FLUSH_MS = 40;
const POLL_MS = 1_500;
const PENDING = "pending-";

const blankMessage = (id: string, role: MessageInfo["role"], parentId: string | null): MessageInfo => ({
  id,
  parentId,
  role,
  content: "",
  reasoning: "",
  status: "complete",
  error: null,
  notice: null,
  provider: null,
  modelName: null,
  inputTokens: null,
  outputTokens: null,
  costUsd: null,
  latencyMs: null,
  createdAt: new Date().toISOString(),
  attachments: [],
});

export function useChat(initial: ConversationDetail | null) {
  const { models, refreshConversations, patchConversation } = useApp();
  const [conversation, setConversation] = useState(initial);
  const [messages, setMessages] = useState<MessageInfo[]>(initial?.messages ?? []);
  const [leafId, setLeafId] = useState<string | null>(initial?.activeLeafId ?? null);
  const [streaming, setStreaming] = useState(false);
  const stopRequested = useRef(false);
  const replyId = useRef<string | null>(null);
  /** True while this tab receives a reply; stored data is behind what it shows. */
  const live = useRef(false);

  const path = useMemo(() => pathTo(messages, leafId), [messages, leafId]);
  const patchMessage = useCallback((id: string, patch: (message: MessageInfo) => Partial<MessageInfo>) => {
    setMessages((list) => list.map((message) => (message.id === id ? { ...message, ...patch(message) } : message)));
  }, []);

  const conversationId = conversation?.id;
  const reload = useCallback(async () => {
    if (!conversationId) return;
    const fresh = await getJson<ConversationDetail>(`/api/conversations/${conversationId}`);
    if (live.current) return;
    setConversation(fresh);
    setMessages(fresh.messages);
    setLeafId(fresh.activeLeafId);
  }, [conversationId]);

  // Going "back" shows a cached page, so check once whether it is out of date.
  const openedId = useRef(initial?.id);
  useEffect(() => {
    if (!openedId.current) return;
    const timer = setTimeout(() => void reload().catch(() => undefined), 0);
    openedId.current = undefined;
    return () => clearTimeout(timer);
  }, [reload]);

  // A reply still being written by the server, after a reload or a lost connection.
  const writingElsewhere = !streaming && path.some((message) => message.status === "streaming");
  useEffect(() => {
    if (!writingElsewhere) return;
    const timer = setInterval(() => void reload().catch(() => undefined), POLL_MS);
    return () => clearInterval(timer);
  }, [writingElsewhere, reload]);

  const run = useCallback(
    async (body: Record<string, unknown>, optimistic: { question: MessageInfo | null; reply: MessageInfo }) => {
      const before = { messages, leafId };
      stopRequested.current = false;
      replyId.current = null;
      live.current = true;
      setStreaming(true);
      setMessages((list) => [...list, ...(optimistic.question ? [optimistic.question] : []), optimistic.reply]);
      setLeafId(optimistic.reply.id);

      let text = "";
      let reasoning = "";
      let timer: ReturnType<typeof setTimeout> | null = null;
      let finished = false;
      let startedId: string | null = null;
      const flush = () => {
        timer = null;
        const id = replyId.current;
        if (id) patchMessage(id, () => ({ content: text, reasoning }));
      };
      const flushNow = () => {
        if (timer) clearTimeout(timer);
        flush();
      };

      const onEvent = (event: ChatEvent) => {
        switch (event.type) {
          case "start": {
            const { assistantMessage: reply, userMessage: question } = event;
            replyId.current = reply.id;
            startedId = event.conversationId;
            setMessages((list) => [
              ...list.filter((message) => !message.id.startsWith(PENDING)),
              ...(question ? [question] : []),
              reply,
            ]);
            setLeafId(reply.id);
            if (stopRequested.current) void requestStop(reply.id);
            if (!body.conversationId) {
              setConversation((current) => ({
                ...(current ?? emptyConversation(body)),
                id: event.conversationId,
                title: event.title,
              }));
              // Updates the address without remounting the page mid-stream.
              window.history.replaceState(null, "", `/chat/${event.conversationId}`);
            }
            refreshConversations();
            break;
          }
          case "text":
          case "reasoning":
            if (event.type === "text") text += event.text;
            else reasoning += event.text;
            timer ??= setTimeout(flush, FLUSH_MS);
            break;
          case "notice":
            if (replyId.current) patchMessage(replyId.current, () => ({ notice: event.text }));
            break;
          case "error":
            flushNow();
            if (replyId.current) patchMessage(replyId.current, () => ({ status: "failed", error: event.message }));
            break;
          case "done":
            flushNow();
            finished = true;
            if (replyId.current) patchMessage(replyId.current, () => ({ status: event.status, ...event.stats }));
            if (event.context) setConversation((current) => current && { ...current, context: event.context! });
            // The title may still follow on this stream, but the reply is over.
            live.current = false;
            setStreaming(false);
            break;
          case "title":
            setConversation((current) => current && { ...current, title: event.title });
            if (startedId) patchConversation(startedId, { title: event.title });
            refreshConversations();
            break;
        }
      };

      try {
        await streamEvents("/api/chat", body, onEvent);
        flushNow();
      } catch (error) {
        // Nothing was stored, so put everything back as it was.
        setMessages(before.messages);
        setLeafId(before.leafId);
        live.current = false;
        setStreaming(false);
        throw error;
      }
      if (!finished) {
        // Cut off mid-reply: polling takes over from here.
        live.current = false;
        setStreaming(false);
      }
    },
    [messages, leafId, patchMessage, refreshConversations, patchConversation],
  );

  const send = useCallback(
    async ({ content, attachments, modelId, effort, parentId, draft }: SendOptions) => {
      const last = path.at(-1);
      // After a failed question there is no reply to follow, so replace it.
      const parent = parentId !== undefined ? parentId : last?.role === "user" ? last.parentId : (last?.id ?? null);
      const model = models.find((candidate) => candidate.id === modelId);
      const question = { ...blankMessage(`${PENDING}question`, "user", parent), content, attachments };
      const reply: MessageInfo = {
        ...blankMessage(`${PENDING}reply`, "assistant", question.id),
        status: "streaming",
        provider: model?.provider ?? null,
        modelName: model?.name ?? null,
      };
      await run(
        {
          action: "send",
          conversationId: conversationId ?? null,
          parentId: parent,
          content,
          attachmentIds: attachments.map((file) => file.id),
          modelId,
          effort,
          ...(conversationId ? {} : draft),
        },
        { question, reply },
      );
    },
    [path, models, run, conversationId],
  );

  const regenerate = useCallback(
    async (message: MessageInfo, modelId: string, effort: string | null) => {
      const model = models.find((candidate) => candidate.id === modelId);
      const reply: MessageInfo = {
        ...blankMessage(`${PENDING}reply`, "assistant", message.parentId),
        status: "streaming",
        provider: model?.provider ?? null,
        modelName: model?.name ?? null,
      };
      try {
        await run(
          { action: "regenerate", conversationId, messageId: message.id, modelId, effort },
          { question: null, reply },
        );
      } catch (error) {
        toast.error(errorText(error));
      }
    },
    [models, run, conversationId],
  );

  const stop = useCallback(() => {
    stopRequested.current = true;
    const id = replyId.current ?? path.findLast((message) => message.status === "streaming")?.id;
    if (id && !id.startsWith(PENDING)) void requestStop(id);
  }, [path]);

  const patchDetails = useCallback(
    async (
      patch: Partial<Pick<ConversationDetail, "systemPrompt" | "assistantOptions" | "activeLeafId" | "contextStartId">>,
    ) => {
      if (!conversationId) return;
      setConversation((current) => current && { ...current, ...patch });
      await api("PATCH", `/api/conversations/${conversationId}`, patch);
    },
    [conversationId],
  );

  /** Shows another version of a question or answer, with whatever followed it. */
  const switchTo = useCallback(
    (messageId: string) => {
      const next = newestLeafUnder(messages, messageId);
      setLeafId(next);
      patchDetails({ activeLeafId: next })
        .then(reload)
        .catch((error: unknown) => toast.error(errorText(error)));
    },
    [messages, patchDetails, reload],
  );

  const setContextStart = useCallback(
    async (messageId: string | null) => {
      try {
        await patchDetails({ contextStartId: messageId });
        await reload();
      } catch (error) {
        toast.error(errorText(error));
      }
    },
    [patchDetails, reload],
  );

  return {
    conversation,
    messages,
    path,
    busy: streaming || writingElsewhere,
    send,
    regenerate,
    stop,
    switchTo,
    setContextStart,
    patchDetails,
  };
}

export type ChatState = ReturnType<typeof useChat>;

async function requestStop(messageId: string) {
  try {
    await api("POST", "/api/chat/stop", { messageId });
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) toast.error(errorText(error));
  }
}

function emptyConversation(body: Record<string, unknown>): ConversationDetail {
  return {
    id: "",
    title: "",
    pinned: false,
    updatedAt: new Date().toISOString(),
    assistant: (body.assistant as string) ?? "general",
    modelId: body.modelId as string,
    effort: body.effort as string | null,
    assistantOptions: (body.assistantOptions as Record<string, string>) ?? {},
    systemPrompt: (body.systemPrompt as string) ?? "",
    activeLeafId: null,
    contextStartId: null,
    context: { used: 0, budget: 0 },
    messages: [],
  };
}
