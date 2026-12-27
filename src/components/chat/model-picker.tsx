"use client";

import { Check, ChevronDown, Eye } from "lucide-react";
import Link from "next/link";
import { Popover } from "radix-ui";
import { useState } from "react";
import { useApp } from "@/components/app/app-context";
import { ProviderFlag } from "@/components/flags";
import { formatPrice } from "@/lib/format";
import { PROVIDER_IDS, PROVIDERS } from "@/lib/providers";
import type { ModelInfo } from "@/lib/types";
import { cn } from "@/lib/utils";

/** The person's default if it is available, otherwise the first model. */
export function pickModel(models: ModelInfo[], ...preferred: (string | null | undefined)[]): ModelInfo | undefined {
  for (const id of preferred) {
    const match = id && models.find((model) => model.id === id);
    if (match) return match;
  }
  return models[0];
}

interface ModelPickerProps {
  value: string | undefined;
  onChange: (modelId: string) => void;
  /** Models already used in another column. */
  exclude?: string[];
  needsVision?: boolean;
  className?: string;
}

export function ModelPicker({ value, onChange, exclude = [], needsVision, className }: ModelPickerProps) {
  const { models } = useApp();
  const [open, setOpen] = useState(false);
  const current = models.find((model) => model.id === value);

  if (!models.length) {
    return (
      <Link
        href="/settings/keys"
        className={cn("rounded-lg px-2.5 py-1.5 text-sm font-semibold text-accent hover:bg-hover", className)}
      >
        Add an API key to start
      </Link>
    );
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={`Model: ${current?.name ?? "none"}. Change model`}
          className={cn(
            "flex h-9 min-w-0 items-center gap-2 rounded-lg px-2.5 text-[15px] font-semibold hover:bg-hover data-[state=open]:bg-hover",
            className,
          )}
        >
          {current && <ProviderFlag provider={current.provider} />}
          <span className="truncate">{current?.name ?? "Choose a model"}</span>
          <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 max-h-[min(70dvh,34rem)] w-[min(24rem,calc(100vw-1.5rem))] animate-rise overflow-y-auto rounded-2xl bg-raised p-2 shadow-pop outline-none"
        >
          {PROVIDER_IDS.map((provider) => {
            const list = models.filter((model) => model.provider === provider);
            if (!list.length) return null;
            return (
              <section key={provider} aria-label={PROVIDERS[provider].name} className="pb-1.5">
                <h3 className="flex items-center gap-2 px-2.5 pb-1 pt-2 text-[13px] font-medium tracking-normal text-muted">
                  <ProviderFlag provider={provider} />
                  {PROVIDERS[provider].name}
                  {list[0].keySource === "own" && <span>· your key</span>}
                </h3>
                {list.map((model) => {
                  const blind = needsVision && !model.supportsVision;
                  const disabled = blind || (exclude.includes(model.id) && model.id !== value);
                  return (
                    <button
                      key={model.id}
                      type="button"
                      disabled={disabled}
                      aria-pressed={model.id === value}
                      onClick={() => {
                        onChange(model.id);
                        setOpen(false);
                      }}
                      className="flex w-full items-start gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-hover disabled:opacity-45 disabled:hover:bg-transparent"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-sm font-semibold">
                          {model.name}
                          {model.supportsVision && <Eye className="size-3.5 text-muted" aria-label="Reads images" />}
                        </span>
                        <span className="block text-[13px] leading-snug text-muted">
                          {blind ? "Cannot read the attached image" : model.description}
                        </span>
                      </span>
                      <span
                        className="shrink-0 pt-0.5 text-right text-xs tabular-nums text-muted"
                        title="Per million tokens, in and out"
                      >
                        {formatPrice(model.inputPrice)} / {formatPrice(model.outputPrice)}
                      </span>
                      <Check
                        className={cn("mt-0.5 size-4 shrink-0 text-accent", model.id !== value && "invisible")}
                        aria-hidden
                      />
                    </button>
                  );
                })}
              </section>
            );
          })}
          <p className="px-2.5 pb-1 pt-1 text-xs text-muted">Prices are US dollars per million tokens, in / out.</p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
