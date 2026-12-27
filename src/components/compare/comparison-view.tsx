"use client";

import { Check, Copy, MessageSquarePlus, PenLine, Play, RefreshCw, Square } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/components/app/app-context";
import { AttachmentList } from "@/components/chat/attachments";
import { Markdown, useCopy } from "@/components/chat/markdown";
import { Reasoning, ReplyNotes } from "@/components/chat/message";
import { ProviderFlag } from "@/components/flags";
import { Button, IconButton } from "@/components/ui/button";
import { Page } from "@/components/ui/page";
import { api, errorText } from "@/lib/api";
import { formatCost, formatNumber, formatSeconds } from "@/lib/format";
import type { ComparisonDetail, ComparisonEntryInfo } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useComparison } from "./use-comparison";

const COLUMNS: Record<number, string> = {
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-2 2xl:grid-cols-4",
};

/** The entry with the lowest value, once every model has answered. */
function lowest(entries: ComparisonEntryInfo[], key: "latencyMs" | "costUsd"): string | null {
  if (entries.some((entry) => entry.status !== "complete" || entry[key] === null)) return null;
  const sorted = entries.toSorted((a, b) => a[key]! - b[key]!);
  return sorted[0][key] === sorted[1][key] ? null : sorted[0].id;
}

export function ComparisonView({ comparison }: { comparison: ComparisonDetail }) {
  const { entries, running, run, runAll, stop } = useComparison(comparison);
  const idle = entries.filter((entry) => entry.status === "idle");
  const fastest = lowest(entries, "latencyMs");
  const cheapest = lowest(entries, "costUsd");

  return (
    <Page
      title="Comparison"
      width="full"
      actions={
        <>
          {running && (
            <Button size="sm" onClick={() => stop().catch((error: unknown) => toast.error(errorText(error)))}>
              <Square className="!size-3 fill-current" /> Stop all
            </Button>
          )}
          {!running && idle.length > 0 && (
            <Button size="sm" variant="primary" onClick={() => runAll(idle.map((entry) => entry.id))}>
              <Play /> Run {idle.length === entries.length ? "comparison" : "the rest"}
            </Button>
          )}
          <Button asChild size="sm" variant="ghost">
            <Link href={`/compare?from=${comparison.id}`}>
              <PenLine /> <span className="max-sm:sr-only">Edit and compare again</span>
            </Link>
          </Button>
        </>
      }
    >
      <div className="max-w-3xl space-y-3">
        <AttachmentList files={comparison.attachments} />
        <Prompt text={comparison.prompt} />
        {comparison.systemPrompt && (
          <details className="text-sm text-muted">
            <summary className="w-fit rounded-md py-0.5 font-medium hover:text-ink">System prompt</summary>
            <p className="mt-2 whitespace-pre-wrap rounded-xl bg-sunken p-4 [overflow-wrap:anywhere]">
              {comparison.systemPrompt}
            </p>
          </details>
        )}
      </div>

      <div className={cn("mt-6 grid gap-x-8 gap-y-10", COLUMNS[entries.length])}>
        {entries.map((entry) => (
          <Answer
            key={entry.id}
            entry={entry}
            comparisonId={comparison.id}
            fastest={entry.id === fastest}
            cheapest={entry.id === cheapest}
            onRun={() => void run(entry.id)}
          />
        ))}
      </div>
    </Page>
  );
}

function Prompt({ text }: { text: string }) {
  const long = text.length > 600;
  const [open, setOpen] = useState(!long);
  return (
    <div>
      <p
        className={cn(
          "whitespace-pre-wrap text-lg font-semibold leading-snug [overflow-wrap:anywhere]",
          !open && "line-clamp-4",
        )}
      >
        {text}
      </p>
      {long && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="mt-1 text-sm font-semibold text-accent hover:underline"
        >
          {open ? "Show less" : "Show all"}
        </button>
      )}
    </div>
  );
}

interface AnswerProps {
  entry: ComparisonEntryInfo;
  comparisonId: string;
  fastest: boolean;
  cheapest: boolean;
  onRun: () => void;
}

function Answer({ entry, comparisonId, fastest, cheapest, onRun }: AnswerProps) {
  const { refreshConversations } = useApp();
  const router = useRouter();
  const { copied, copy } = useCopy();
  const [opening, setOpening] = useState(false);
  const active = entry.status === "streaming";

  const openChat = async () => {
    setOpening(true);
    try {
      const { conversationId } = await api<{ conversationId: string }>(
        "POST",
        `/api/compare/${comparisonId}/continue`,
        { entryId: entry.id },
      );
      refreshConversations();
      router.push(`/chat/${conversationId}`);
    } catch (error) {
      toast.error(errorText(error));
      setOpening(false);
    }
  };

  return (
    <article aria-label={entry.modelName} aria-busy={active} className="min-w-0">
      <header className="sticky top-0 z-10 -mt-1 flex h-12 items-center gap-2 border-b border-line bg-panel text-[15px] font-semibold">
        <ProviderFlag provider={entry.provider} className={cn("size-5", active && "hoist")} />
        <h2 className="min-w-0 flex-1 truncate tracking-normal">{entry.modelName}</h2>
        {!active && entry.status !== "idle" && (
          <div className="-mr-2 flex">
            {entry.content && (
              <IconButton
                label={copied ? "Copied" : "Copy answer"}
                size="icon-sm"
                onClick={() => void copy(entry.content)}
              >
                {copied ? <Check /> : <Copy />}
              </IconButton>
            )}
            <IconButton label="Run this model again" size="icon-sm" onClick={onRun}>
              <RefreshCw />
            </IconButton>
          </div>
        )}
      </header>
      <div className="pt-4">
        <Reasoning text={entry.reasoning} active={active && !entry.content} />
        {entry.content ? (
          <Markdown>{entry.content}</Markdown>
        ) : (
          <>
            {active && !entry.reasoning && <p className="text-muted">Writing…</p>}
            {entry.status === "idle" && <p className="text-muted">Not run yet.</p>}
          </>
        )}
        {entry.status === "stopped" && <p className="mt-3 text-[13px] text-muted">You stopped this answer.</p>}
        <ReplyNotes notice={entry.notice} error={entry.error} onRetry={onRun} />

        {entry.inputTokens !== null &&
          entry.outputTokens !== null &&
          entry.inputTokens + entry.outputTokens > 0 &&
          !active && (
            <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-3 text-sm">
              <Stat
                label="Time"
                value={entry.latencyMs === null ? "–" : formatSeconds(entry.latencyMs)}
                best={fastest ? "Fastest" : null}
              />
              <Stat label="Tokens" value={formatNumber(entry.inputTokens + entry.outputTokens)} />
              <Stat
                label="Est. cost"
                value={entry.costUsd === null ? "–" : formatCost(entry.costUsd)}
                best={cheapest ? "Cheapest" : null}
              />
            </dl>
          )}
        {entry.content && !active && (
          <Button size="sm" className="mt-4" loading={opening} onClick={() => void openChat()}>
            {!opening && <MessageSquarePlus />} Continue in a chat
          </Button>
        )}
      </div>
    </article>
  );
}

function Stat({ label, value, best = null }: { label: string; value: string; best?: string | null }) {
  return (
    <div>
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="font-semibold">
        {value}
        {best && <span className="block text-[13px] font-medium text-good">{best}</span>}
      </dd>
    </div>
  );
}
