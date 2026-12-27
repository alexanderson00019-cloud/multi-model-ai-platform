"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, errorText, getJson, streamEvents } from "@/lib/api";
import type { ComparisonDetail, ComparisonEntryInfo } from "@/lib/types";

const FLUSH_MS = 50;
const POLL_MS = 1_500;

/**
 * Comparisons created in this tab and not started yet. Opening an old one by
 * its address must never spend tokens, so only these start by themselves.
 */
const queued = new Set<string>();
export const queueRun = (id: string) => void queued.add(id);

export function useComparison(initial: ComparisonDetail) {
  const [entries, setEntries] = useState(initial.entries);
  /** Entries this tab is receiving; stored data is behind what it shows. */
  const live = useRef(new Set<string>());

  const patch = useCallback((id: string, change: Partial<ComparisonEntryInfo>) => {
    setEntries((list) => list.map((entry) => (entry.id === id ? { ...entry, ...change } : entry)));
  }, []);

  const reload = useCallback(async () => {
    const fresh = await getJson<ComparisonDetail>(`/api/compare/${initial.id}`);
    setEntries((list) =>
      list.map((entry) =>
        live.current.has(entry.id) ? entry : (fresh.entries.find((row) => row.id === entry.id) ?? entry),
      ),
    );
  }, [initial.id]);

  const run = useCallback(
    async (id: string) => {
      if (live.current.has(id)) return;
      live.current.add(id);
      patch(id, {
        status: "streaming",
        content: "",
        reasoning: "",
        error: null,
        notice: null,
        inputTokens: null,
        outputTokens: null,
        costUsd: null,
        latencyMs: null,
      });
      let content = "";
      let reasoning = "";
      let timer: ReturnType<typeof setTimeout> | null = null;
      const flush = () => {
        if (timer) clearTimeout(timer);
        timer = null;
        patch(id, { content, reasoning });
      };
      try {
        await streamEvents(`/api/compare/${initial.id}/run`, { entryId: id }, (event) => {
          if (event.type === "text" || event.type === "reasoning") {
            if (event.type === "text") content += event.text;
            else reasoning += event.text;
            timer ??= setTimeout(flush, FLUSH_MS);
          } else if (event.type === "notice") {
            patch(id, { notice: event.text });
          } else if (event.type === "error") {
            flush();
            patch(id, { status: "failed", error: event.message });
          } else if (event.type === "done") {
            flush();
            patch(id, { status: event.status, ...event.stats });
          }
        });
        flush();
      } catch (error) {
        // Running in another tab: polling shows its progress.
        const elsewhere = error instanceof ApiError && error.code === "already_running";
        if (!elsewhere) patch(id, { status: "failed", error: errorText(error) });
      } finally {
        // An unfinished entry keeps its "streaming" status, so polling takes over.
        live.current.delete(id);
      }
    },
    [initial.id, patch],
  );

  const runAll = useCallback((ids: string[]) => ids.forEach((id) => void run(id)), [run]);

  useEffect(() => {
    if (!queued.delete(initial.id)) return;
    runAll(initial.entries.filter((entry) => entry.status === "idle").map((entry) => entry.id));
  }, [initial, runAll]);

  const running = entries.some((entry) => entry.status === "streaming");
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void reload().catch(() => undefined), POLL_MS);
    return () => clearInterval(timer);
  }, [running, reload]);

  const stop = useCallback(() => api("POST", `/api/compare/${initial.id}/stop`), [initial.id]);

  return { entries, running, run, runAll, stop };
}
