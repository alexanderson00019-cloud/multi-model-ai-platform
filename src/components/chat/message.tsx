"use client";

import { Check, ChevronLeft, ChevronRight, CircleAlert, Copy, Info, PenLine, RefreshCw } from "lucide-react";
import { memo, useState } from "react";
import { ProviderFlag } from "@/components/flags";
import { Button, IconButton } from "@/components/ui/button";
import { formatCost, formatNumber, formatSeconds } from "@/lib/format";
import type { MessageInfo } from "@/lib/types";
import { AttachmentList } from "./attachments";
import { Markdown, useCopy } from "./markdown";

interface VersionProps {
  position: number;
  total: number;
  disabled: boolean;
  onMove: (step: -1 | 1) => void;
}

function Versions({ position, total, disabled, onMove }: VersionProps) {
  if (total < 2) return null;
  return (
    <div className="flex items-center text-[13px] tabular-nums text-muted" role="group" aria-label="Versions">
      <IconButton
        label="Previous version"
        size="icon-sm"
        className="w-6"
        disabled={disabled || position === 0}
        onClick={() => onMove(-1)}
      >
        <ChevronLeft />
      </IconButton>
      <span>
        {position + 1} of {total}
      </span>
      <IconButton
        label="Next version"
        size="icon-sm"
        className="w-6"
        disabled={disabled || position === total - 1}
        onClick={() => onMove(1)}
      >
        <ChevronRight />
      </IconButton>
    </div>
  );
}

interface MessageProps {
  message: MessageInfo;
  versionIndex: number;
  versionCount: number;
  busy: boolean;
  onMove: (message: MessageInfo, step: -1 | 1) => void;
  onEdit: (message: MessageInfo, content: string) => Promise<void>;
  onRegenerate: (message: MessageInfo) => void;
}

const actions =
  "flex items-center gap-0.5 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100";

export const Message = memo(function Message(props: MessageProps) {
  return props.message.role === "user" ? <UserMessage {...props} /> : <AssistantMessage {...props} />;
});

function UserMessage({ message, versionIndex, versionCount, busy, onMove, onEdit }: MessageProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const { copied, copy } = useCopy();

  if (draft !== null) {
    const submit = async () => {
      setDraft(null);
      try {
        await onEdit(message, draft);
      } catch {
        setDraft(draft);
      }
    };
    return (
      <div className="ml-auto w-full max-w-2xl rounded-2xl bg-accent-tint p-3">
        <textarea
          autoFocus
          aria-label="Edit message"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setDraft(null);
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void submit();
          }}
          rows={Math.min(12, draft.split("\n").length + 1)}
          className="w-full resize-y rounded-lg bg-raised p-3 text-base leading-relaxed"
        />
        <div className="mt-2 flex items-center justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
            Cancel
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={busy || (!draft.trim() && !message.attachments.length) || draft === message.content}
            onClick={() => void submit()}
          >
            Send again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <article aria-label="You" className="group flex flex-col items-end gap-1.5">
      <AttachmentList files={message.attachments} />
      {message.content && (
        <div className="max-w-[min(85%,42rem)] whitespace-pre-wrap rounded-2xl rounded-br-md bg-accent-tint px-4 py-2.5 text-base leading-relaxed [overflow-wrap:anywhere]">
          {message.content}
        </div>
      )}
      <div className="flex h-8 items-center gap-1">
        <div className={actions}>
          <IconButton label={copied ? "Copied" : "Copy"} size="icon-sm" onClick={() => void copy(message.content)}>
            {copied ? <Check /> : <Copy />}
          </IconButton>
          <IconButton
            label="Edit and send again"
            size="icon-sm"
            disabled={busy}
            onClick={() => setDraft(message.content)}
          >
            <PenLine />
          </IconButton>
        </div>
        <Versions
          position={versionIndex}
          total={versionCount}
          disabled={busy}
          onMove={(step) => onMove(message, step)}
        />
      </div>
    </article>
  );
}

export function Reasoning({ text, active }: { text: string; active: boolean }) {
  if (!text) return null;
  return (
    <details className="mb-3 text-sm text-muted">
      <summary className="w-fit rounded-md py-0.5 font-medium hover:text-ink">
        {active ? "Thinking…" : "Show thinking"}
      </summary>
      <div className="mt-2 max-h-80 overflow-y-auto whitespace-pre-wrap rounded-xl bg-sunken p-4 leading-relaxed [overflow-wrap:anywhere]">
        {text}
      </div>
    </details>
  );
}

export function ReplyNotes({
  notice,
  error,
  onRetry,
}: {
  notice: string | null;
  error: string | null;
  onRetry?: () => void;
}) {
  return (
    <>
      {notice && (
        <p className="mt-3 flex gap-2 text-[13px] text-muted">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {notice}
        </p>
      )}
      {error && (
        <div role="alert" className="mt-3 flex items-start gap-2.5 rounded-xl bg-danger-tint px-4 py-3 text-sm">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
          <p className="flex-1">{error}</p>
          {onRetry && (
            <button type="button" onClick={onRetry} className="shrink-0 font-semibold text-danger hover:underline">
              Try again
            </button>
          )}
        </div>
      )}
    </>
  );
}

type Stats = Pick<MessageInfo, "inputTokens" | "outputTokens" | "costUsd" | "latencyMs">;

export function ReplyStats({ inputTokens, outputTokens, costUsd, latencyMs }: Stats) {
  // Zero when the provider refused the request.
  if (inputTokens === null || outputTokens === null || inputTokens + outputTokens === 0) return null;
  return (
    <p className="text-[13px] text-muted">
      <span title={`${formatNumber(inputTokens)} in, ${formatNumber(outputTokens)} out`}>
        {formatNumber(inputTokens + outputTokens)} tokens
      </span>
      {costUsd !== null && <span title="Estimated from list prices"> · {formatCost(costUsd)}</span>}
      {latencyMs !== null && <span className="max-sm:hidden"> · {formatSeconds(latencyMs)}</span>}
    </p>
  );
}

function AssistantMessage({ message, versionIndex, versionCount, busy, onMove, onRegenerate }: MessageProps) {
  const { copied, copy } = useCopy();
  const active = message.status === "streaming";
  return (
    <article aria-label={message.modelName ?? "Reply"} aria-busy={active} className="group">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
        {message.provider && (
          <ProviderFlag provider={message.provider} className={active ? "hoist size-5" : "size-5"} />
        )}
        {message.modelName}
      </div>
      <Reasoning text={message.reasoning} active={active && !message.content} />
      {message.content ? (
        <Markdown>{message.content}</Markdown>
      ) : (
        active && !message.reasoning && <p className="text-muted">Writing…</p>
      )}
      {message.status === "stopped" && (
        <p className="mt-3 text-[13px] text-muted">
          {message.content ? "You stopped this reply." : "Stopped before anything was written."}
        </p>
      )}
      <ReplyNotes
        notice={message.notice}
        error={message.error}
        onRetry={busy ? undefined : () => onRegenerate(message)}
      />
      {!active && (
        <div className="mt-2 flex min-h-8 flex-wrap items-center gap-x-1">
          {message.content && (
            <IconButton
              label={copied ? "Copied" : "Copy reply"}
              size="icon-sm"
              className="-ml-2"
              onClick={() => void copy(message.content)}
            >
              {copied ? <Check /> : <Copy />}
            </IconButton>
          )}
          <IconButton
            label="Write another version"
            size="icon-sm"
            disabled={busy}
            onClick={() => onRegenerate(message)}
          >
            <RefreshCw />
          </IconButton>
          <Versions
            position={versionIndex}
            total={versionCount}
            disabled={busy}
            onMove={(step) => onMove(message, step)}
          />
          <div className="ml-auto">
            <ReplyStats {...message} />
          </div>
        </div>
      )}
    </article>
  );
}
