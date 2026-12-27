"use client";

import { useState } from "react";
import { axisTicks, formatDay } from "@/lib/chart";
import { formatCompact, formatNumber } from "@/lib/format";
import { PROVIDER_IDS, PROVIDERS, type ProviderId } from "@/lib/providers";
import { cn } from "@/lib/utils";

const COLORS: Record<ProviderId, string> = {
  openai: "bg-(--chart-openai)",
  gemini: "bg-(--chart-gemini)",
  deepseek: "bg-(--chart-deepseek)",
};

export type DailyTokens = { day: string } & Record<ProviderId, number>;

const totalOf = (day: DailyTokens) => PROVIDER_IDS.reduce((sum, id) => sum + day[id], 0);

/** Tokens per day, stacked by provider. Arrow keys move between days. */
export function UsageChart({ daily }: { daily: DailyTokens[] }) {
  const [active, setActive] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const ticks = axisTicks(Math.max(...daily.map(totalOf)));
  const top = ticks.at(-1)!;
  const shown = active === null ? null : daily[active];
  const labelEvery = Math.ceil(daily.length / 6);

  if (top === 0) {
    return (
      <p className="rounded-xl bg-sunken px-5 py-8 text-center text-sm text-muted">No tokens used in this period.</p>
    );
  }

  return (
    <figure>
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px]">
        <figcaption className="font-semibold">Tokens per day</figcaption>
        <ul className="flex flex-wrap gap-x-4 text-muted">
          {PROVIDER_IDS.map((id) => (
            <li key={id} className="flex items-center gap-1.5">
              <span aria-hidden className={cn("size-2.5 rounded-[3px]", COLORS[id])} />
              {PROVIDERS[id].name}
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => setAsTable(!asTable)}
          className="ml-auto font-semibold text-accent hover:underline"
        >
          {asTable ? "Show as chart" : "Show as table"}
        </button>
      </div>

      {asTable ? (
        <DailyTable daily={daily} />
      ) : (
        <div className="flex gap-2">
          <div className="relative h-52 w-10 shrink-0 text-right text-xs tabular-nums text-muted" aria-hidden>
            {ticks.map((tick) => (
              <span
                key={tick}
                className="absolute right-0 translate-y-1/2 leading-none"
                style={{ bottom: `${(tick / top) * 100}%` }}
              >
                {formatCompact(tick)}
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div
              role="group"
              tabIndex={0}
              aria-label="Tokens per day. Use the left and right arrow keys to read each day."
              className="relative h-52 rounded"
              onKeyDown={(event) => {
                const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
                if (!step) return;
                event.preventDefault();
                setActive((current) =>
                  Math.min(daily.length - 1, Math.max(0, (current ?? daily.length - 1 - step) + step)),
                );
              }}
              onFocus={(event) =>
                event.target.matches(":focus-visible") && setActive((current) => current ?? daily.length - 1)
              }
              onBlur={() => setActive(null)}
              onPointerLeave={() => setActive(null)}
            >
              {ticks.map((tick) => (
                <div
                  key={tick}
                  className={cn("absolute inset-x-0 h-px", tick === 0 ? "bg-line-strong" : "bg-line")}
                  style={{ bottom: `${(tick / top) * 100}%` }}
                />
              ))}
              <div className="absolute inset-0 flex">
                {daily.map((day, index) => (
                  <div
                    key={day.day}
                    onPointerMove={() => setActive(index)}
                    onPointerDown={() => setActive(index)}
                    className={cn(
                      "flex h-full flex-1 flex-col justify-end px-px transition-opacity",
                      active !== null && active !== index && "opacity-45",
                    )}
                  >
                    <Column day={day} top={top} />
                  </div>
                ))}
              </div>
              {shown && active !== null && <Tooltip day={shown} position={(active + 0.5) / daily.length} />}
            </div>
            <div className="relative mt-2 h-4 text-xs text-muted" aria-hidden>
              {daily.map((day, index) =>
                (daily.length - 1 - index) % labelEvery === 0 && index >= labelEvery / 2 ? (
                  <span
                    key={day.day}
                    className={cn(
                      "absolute whitespace-nowrap",
                      index === daily.length - 1 ? "right-0" : "-translate-x-1/2",
                    )}
                    style={
                      index === daily.length - 1 ? undefined : { left: `${((index + 0.5) / daily.length) * 100}%` }
                    }
                  >
                    {formatDay(day.day)}
                  </span>
                ) : null,
              )}
            </div>
          </div>
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {shown && !asTable && `${formatDay(shown.day, true)}: ${formatNumber(totalOf(shown))} tokens`}
      </p>
    </figure>
  );
}

function Column({ day, top }: { day: DailyTokens; top: number }) {
  const total = totalOf(day);
  if (!total) return null;
  // Drawn top to bottom, so the first provider sits on the baseline.
  const parts = PROVIDER_IDS.toReversed().filter((id) => day[id] > 0);
  return (
    <div
      className="mx-auto flex w-full max-w-6 flex-col gap-0.5"
      style={{ height: `${(total / top) * 100}%`, minHeight: 3 }}
    >
      {parts.map((id, index) => (
        <div
          key={id}
          className={cn("min-h-px w-full", COLORS[id], index === 0 && "rounded-t")}
          style={{ flexGrow: day[id], flexBasis: 0 }}
        />
      ))}
    </div>
  );
}

function Tooltip({ day, position }: { day: DailyTokens; position: number }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute top-1 z-10 min-w-44 rounded-xl bg-raised px-3.5 py-2.5 text-[13px] shadow-pop"
      style={
        position > 0.5
          ? { right: `calc(${(1 - position) * 100}% + 16px)` }
          : { left: `calc(${position * 100}% + 16px)` }
      }
    >
      <p className="mb-1.5 text-muted">{formatDay(day.day, true)}</p>
      {PROVIDER_IDS.map((id) => (
        <p key={id} className="flex items-center gap-2">
          <span className={cn("h-0.5 w-3 rounded-full", COLORS[id])} />
          <span className="font-semibold tabular-nums">{formatNumber(day[id])}</span>
          <span className="text-muted">{PROVIDERS[id].name}</span>
        </p>
      ))}
      <p className="mt-1.5 border-t border-line pt-1.5">
        <span className="font-semibold tabular-nums">{formatNumber(totalOf(day))}</span>{" "}
        <span className="text-muted">in total</span>
      </p>
    </div>
  );
}

function DailyTable({ daily }: { daily: DailyTokens[] }) {
  return (
    <div className="max-h-72 overflow-auto rounded-xl border border-line">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-sunken text-left text-[13px] text-muted">
          <tr>
            <th className="px-3 py-2 font-medium">Day (UTC)</th>
            {PROVIDER_IDS.map((id) => (
              <th key={id} className="px-3 py-2 text-right font-medium">
                {PROVIDERS[id].name}
              </th>
            ))}
            <th className="px-3 py-2 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody>
          {daily.toReversed().map((day) => (
            <tr key={day.day} className="border-t border-line">
              <td className="whitespace-nowrap px-3 py-1.5">{formatDay(day.day)}</td>
              {PROVIDER_IDS.map((id) => (
                <td key={id} className="px-3 py-1.5 text-right tabular-nums">
                  {formatNumber(day[id])}
                </td>
              ))}
              <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{formatNumber(totalOf(day))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
