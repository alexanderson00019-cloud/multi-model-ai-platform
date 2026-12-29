"use client";

import { ArrowUp, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ProviderFlag } from "@/components/flags";
import { Button, IconButton } from "@/components/ui/button";
import { errorText, streamEvents } from "@/lib/api";
import { DEMO_MAX_MESSAGE, DEMO_MAX_TURNS, type ExampleTurn } from "@/lib/examples";
import type { ProviderId } from "@/lib/providers";
import { Turn } from "./transcript";

interface DemoChatProps {
  slug: string;
  name: string;
  greeting: string;
  starters: string[];
  models: { provider: ProviderId; name: string }[];
}

/** A live conversation with an example. Nothing is stored: a reload starts over. */
export function DemoChat({ slug, name, greeting, starters, models }: DemoChatProps) {
  const [provider, setProvider] = useState(models[0].provider);
  const [turns, setTurns] = useState<ExampleTurn[]>([]);
  /** The reply being written, or null when nothing is running. */
  const [reply, setReply] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const busy = reply !== null;
  const full = turns.length >= DEMO_MAX_TURNS;

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [turns, reply, error]);

  async function ask(text: string) {
    const question = text.trim();
    if (!question || busy || full) return;
    const asked: ExampleTurn[] = [...turns, { role: "user", text: question }];
    setTurns(asked);
    setDraft("");
    setError(null);
    setReply("");
    let answer = "";
    let failure: string | null = null;
    try {
      await streamEvents("/api/demo", { example: slug, provider, turns: asked }, (event) => {
        if (event.type === "text") setReply((answer += event.text));
        else if (event.type === "error") failure = event.message;
      });
      if (!answer && !failure) failure = "The reply was interrupted. Try again.";
    } catch (cause) {
      failure = errorText(cause);
    }
    if (answer) {
      setTurns([...asked, { role: "assistant", text: answer }]);
    } else {
      // Put the question back, so it can be sent again.
      setTurns(turns);
      setDraft(question);
    }
    setError(failure);
    setReply(null);
    box.current?.focus();
  }

  function restart() {
    setTurns([]);
    setError(null);
    setDraft("");
    box.current?.focus();
  }

  return (
    <section
      aria-label={`Chat with ${name}`}
      className="flex h-[min(36rem,80dvh)] flex-col rounded-2xl border border-line"
    >
      <div className="flex min-h-14 items-center gap-2 border-b border-line py-1.5 pl-5 pr-2">
        <label className="flex min-w-0 items-center gap-2 text-sm">
          <ProviderFlag provider={provider} />
          <span className="text-muted max-sm:sr-only">Answered by</span>
          <select
            value={provider}
            disabled={busy}
            onChange={(event) => setProvider(event.target.value as ProviderId)}
            className="h-9 min-w-0 rounded-lg bg-transparent font-semibold [&>option]:bg-raised [&>option]:text-ink"
          >
            {models.map((model) => (
              <option key={model.provider} value={model.provider}>
                {model.name}
              </option>
            ))}
          </select>
        </label>
        <IconButton label="Start again" className="ml-auto" onClick={restart} disabled={busy || !turns.length}>
          <RotateCcw />
        </IconButton>
      </div>

      <div
        ref={scroller}
        tabIndex={0}
        role="region"
        aria-label="Conversation"
        className="min-h-0 flex-1 overflow-y-auto p-5 -outline-offset-2"
      >
        <ol className="space-y-5" aria-live="polite" aria-busy={busy}>
          <Turn turn={{ role: "assistant", text: greeting }} speaker={name} />
          {turns.map((turn, index) => (
            <Turn key={index} turn={turn} speaker={name} />
          ))}
          {reply && <Turn turn={{ role: "assistant", text: reply }} speaker={name} />}
        </ol>
        {reply === "" && <p className="mt-5 animate-pulse text-sm text-muted">Writing a reply</p>}
        {!turns.length && !busy && (
          <ul className="mt-5 flex flex-wrap gap-2">
            {starters.map((starter) => (
              <li key={starter}>
                <Button
                  size="sm"
                  className="h-auto min-h-8 whitespace-normal py-1.5 text-left"
                  onClick={() => void ask(starter)}
                >
                  {starter}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p role="alert" className="mt-5 rounded-lg bg-danger-tint px-3 py-2.5 text-sm text-danger">
            {error}
          </p>
        )}
        {full && (
          <p className="mt-5 text-sm text-muted">
            This demo conversation is full.{" "}
            <button type="button" onClick={restart} className="font-semibold text-accent hover:underline">
              Start again
            </button>
          </p>
        )}
      </div>

      <form
        className="p-3 pt-0"
        onSubmit={(event) => {
          event.preventDefault();
          void ask(draft);
        }}
      >
        <div className="flex items-end gap-2 rounded-xl border border-line-strong bg-raised p-1.5 focus-within:border-accent">
          <textarea
            ref={box}
            aria-label={`Message to ${name}`}
            rows={1}
            maxLength={DEMO_MAX_MESSAGE}
            disabled={full}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void ask(draft);
              }
            }}
            placeholder="Write a message"
            className="field-sizing-content max-h-36 min-h-9 flex-1 resize-none bg-transparent px-2.5 py-1.5 leading-6 outline-none placeholder:text-muted"
          />
          <Button
            type="submit"
            variant="primary"
            size="icon"
            aria-label="Send"
            disabled={busy || full || !draft.trim()}
          >
            <ArrowUp />
          </Button>
        </div>
        <p className="pt-2 text-center text-xs text-muted">
          AI can make mistakes. Your messages go to the model&apos;s provider and are not saved here.
        </p>
      </form>
    </section>
  );
}
