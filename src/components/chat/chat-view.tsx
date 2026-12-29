"use client";

import { ArrowDown, SlidersHorizontal } from "lucide-react";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/components/app/app-context";
import { PageHeader } from "@/components/app/app-shell";
import { IconButton } from "@/components/ui/button";
import { errorText } from "@/lib/api";
import { ASSISTANTS, normalizeOptions, type AssistantId } from "@/lib/assistants";
import { siblingsOf } from "@/lib/tree";
import type { AttachmentInfo, ConversationDetail, MessageInfo } from "@/lib/types";
import { Composer, type ComposerHandle } from "./composer";
import { ContextMeter } from "./context-meter";
import { ConversationSettings } from "./conversation-settings";
import { Message } from "./message";
import { ModelPicker, pickModel } from "./model-picker";
import { StartScreen } from "./start-screen";
import { useChat } from "./use-chat";

/** A chat that starts with instructions, such as an example from the public site. */
export interface ChatTemplate {
  name: string;
  instructions: string;
  starters: string[];
}

interface ChatViewProps {
  initial: ConversationDetail | null;
  initialAssistant?: AssistantId;
  template?: ChatTemplate;
}

export function ChatView({ initial, initialAssistant = "general", template }: ChatViewProps) {
  const { user, models, settings } = useApp();
  const chat = useChat(initial);
  const { conversation, messages, path, busy, send, regenerate, stop, switchTo } = chat;

  const [modelId, setModelId] = useState(() => pickModel(models, initial?.modelId, settings.defaultModelId)?.id);
  const [effort, setEffort] = useState<string | null>(initial?.effort ?? null);
  const [assistant, setAssistant] = useState<AssistantId>((initial?.assistant as AssistantId) ?? initialAssistant);
  const [options, setOptions] = useState(() => initial?.assistantOptions ?? normalizeOptions(initialAssistant, {}));
  const [systemPrompt, setSystemPrompt] = useState(initial?.systemPrompt ?? template?.instructions ?? "");
  const [showSettings, setShowSettings] = useState(false);
  const [needsVision, setNeedsVision] = useState(false);
  const composer = useRef<ComposerHandle>(null);
  const model = models.find((candidate) => candidate.id === modelId);
  const started = path.length > 0;

  // ── Scrolling: follow new text unless the reader has scrolled up ──
  const scroller = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [showJump, setShowJump] = useState(false);
  const toBottom = useCallback((behavior: ScrollBehavior = "instant") => {
    following.current = true;
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior });
  }, []);
  useLayoutEffect(() => {
    if (following.current) toBottom();
  }, [path, toBottom]);
  const onScroll = () => {
    const element = scroller.current;
    if (!element) return;
    const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
    following.current = distance < 80;
    setShowJump(distance > 240);
  };

  useEffect(() => {
    if (matchMedia("(hover: hover)").matches) composer.current?.focus();
  }, [started]);

  useEffect(() => {
    if (conversation?.title) document.title = `${conversation.title} · Parley`;
  }, [conversation?.title]);

  const submit = useCallback(
    async (content: string, attachments: AttachmentInfo[], parentId?: string | null) => {
      if (!modelId) return;
      toBottom();
      try {
        await send({
          content,
          attachments,
          modelId,
          effort,
          parentId,
          draft: { assistant, assistantOptions: options, systemPrompt },
        });
      } catch (error) {
        toast.error(errorText(error), { duration: 8_000 });
        throw error;
      }
    },
    [modelId, effort, assistant, options, systemPrompt, send, toBottom],
  );

  const onRegenerate = useCallback(
    (message: MessageInfo) => {
      if (!modelId) return;
      toBottom();
      void regenerate(message, modelId, effort);
    },
    [modelId, effort, regenerate, toBottom],
  );
  const onEdit = useCallback(
    (message: MessageInfo, content: string) => submit(content, message.attachments, message.parentId),
    [submit],
  );
  const onMove = useCallback(
    (message: MessageInfo, step: -1 | 1) => {
      const versions = siblingsOf(messages, message);
      const target = versions[versions.findIndex((other) => other.id === message.id) + step];
      if (target) {
        following.current = false;
        switchTo(target.id);
      }
    },
    [messages, switchTo],
  );

  const input = (
    <Composer
      ref={composer}
      model={model}
      effort={effort}
      onEffortChange={setEffort}
      placeholder={started ? "Reply" : ASSISTANTS[assistant].placeholder}
      busy={busy}
      onSend={submit}
      onStop={stop}
      onImagesChange={setNeedsVision}
    />
  );
  const lastId = path.at(-1)?.id;

  return (
    <>
      <PageHeader>
        <ModelPicker value={modelId} onChange={setModelId} needsVision={needsVision} />
        <div className="ml-auto flex items-center">
          {started && conversation && (
            <ContextMeter
              {...conversation.context}
              cleared={Boolean(conversation.contextStartId)}
              disabled={busy}
              onClear={() => lastId && void chat.setContextStart(lastId)}
              onRestore={() => void chat.setContextStart(null)}
            />
          )}
          <IconButton
            label="Instructions for this chat"
            onClick={() => setShowSettings(true)}
            className={systemPrompt ? "text-accent" : undefined}
          >
            <SlidersHorizontal />
          </IconButton>
        </div>
      </PageHeader>

      {started ? (
        <>
          <div className="relative min-h-0 flex-1">
            <div ref={scroller} onScroll={onScroll} className="h-full overflow-y-auto" data-testid="messages">
              <div className="mx-auto w-full max-w-3xl space-y-6 px-4 pb-8 pt-4 sm:px-6">
                {path.map((message) => {
                  const versions = siblingsOf(messages, message);
                  return (
                    <Fragment key={message.id}>
                      <Message
                        message={message}
                        versionIndex={versions.findIndex((other) => other.id === message.id)}
                        versionCount={versions.length}
                        busy={busy}
                        onMove={onMove}
                        onEdit={onEdit}
                        onRegenerate={onRegenerate}
                      />
                      {conversation?.contextStartId === message.id && (
                        <p className="flex items-center gap-4 text-[13px] text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
                          Context cleared. The model no longer sees what is above.
                        </p>
                      )}
                    </Fragment>
                  );
                })}
              </div>
            </div>
            {showJump && (
              <IconButton
                label="Go to the latest message"
                side="top"
                onClick={() => toBottom("smooth")}
                className="absolute bottom-3 left-1/2 -translate-x-1/2 animate-rise rounded-full bg-raised text-ink shadow-pop"
              >
                <ArrowDown />
              </IconButton>
            )}
          </div>
          <div className="mx-auto w-full max-w-3xl px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
            {input}
            <p className="pt-2 text-center text-xs text-muted">AI can make mistakes. Check important facts.</p>
          </div>
        </>
      ) : (
        <StartScreen
          name={user.name}
          assistant={assistant}
          values={options}
          onChange={setOptions}
          onAssistantChange={(id) => {
            setAssistant(id);
            setOptions(normalizeOptions(id, {}));
            composer.current?.focus();
          }}
          onStarter={(text) => composer.current?.setText(text)}
          onAttach={() => composer.current?.openFiles()}
          composer={input}
          template={systemPrompt ? template : undefined}
          onEditInstructions={() => setShowSettings(true)}
        />
      )}

      {showSettings && (
        <ConversationSettings
          assistant={assistant}
          options={options}
          systemPrompt={systemPrompt}
          onClose={() => setShowSettings(false)}
          onSave={async (value) => {
            await chat.patchDetails(value);
            setSystemPrompt(value.systemPrompt);
            setOptions(value.assistantOptions);
          }}
        />
      )}
    </>
  );
}
