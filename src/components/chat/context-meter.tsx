"use client";

import { Popover } from "radix-ui";
import { Button } from "@/components/ui/button";
import { formatCompact, formatNumber } from "@/lib/format";

interface ContextMeterProps {
  used: number;
  budget: number;
  cleared: boolean;
  disabled: boolean;
  onClear: () => void;
  onRestore: () => void;
}

/** How much of the conversation the model will read with the next message. */
export function ContextMeter({ used, budget, cleared, disabled, onClear, onRestore }: ContextMeterProps) {
  if (!budget) return null;
  const share = Math.min(1, used / budget);
  const circumference = 2 * Math.PI * 7;
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={`Context: about ${Math.round(share * 100)} percent used`}
          className="flex h-9 items-center gap-2 rounded-lg px-2.5 text-[13px] font-medium tabular-nums text-muted hover:bg-hover hover:text-ink"
        >
          <svg viewBox="0 0 18 18" className="size-4.5 -rotate-90" aria-hidden>
            <circle cx="9" cy="9" r="7" fill="none" strokeWidth="2.5" className="stroke-line" />
            <circle
              cx="9"
              cy="9"
              r="7"
              fill="none"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={`${Math.max(share, 0.02) * circumference} ${circumference}`}
              className={share > 0.85 ? "stroke-danger" : "stroke-accent"}
            />
          </svg>
          <span className="max-sm:hidden">{Math.round(share * 100)}%</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 w-76 animate-rise rounded-2xl bg-raised p-4 text-sm shadow-pop outline-none"
        >
          <h3 className="font-bold">Context</h3>
          <p className="mt-1 tabular-nums">
            About {formatNumber(used)} of {formatCompact(budget)} tokens
          </p>
          <p className="mt-2 text-muted">
            The model rereads this much with every message. When it is full, older messages are summarized or left out.
          </p>
          <Popover.Close asChild>
            {cleared ? (
              <Button size="sm" className="mt-3 w-full" disabled={disabled} onClick={onRestore}>
                Bring back earlier messages
              </Button>
            ) : (
              <Button size="sm" className="mt-3 w-full" disabled={disabled || used === 0} onClick={onClear}>
                Clear context
              </Button>
            )}
          </Popover.Close>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
