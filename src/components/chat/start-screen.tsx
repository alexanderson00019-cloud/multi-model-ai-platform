"use client";

import { Code, FileSearch, Languages, ListCollapse, MessageCircle, PenLine, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ASSISTANT_LIST, ASSISTANTS, type AssistantId } from "@/lib/assistants";
import { cn } from "@/lib/utils";
import type { ChatTemplate } from "./chat-view";

export const ASSISTANT_ICONS: Record<AssistantId, typeof Code> = {
  general: MessageCircle,
  writing: PenLine,
  coding: Code,
  summarize: ListCollapse,
  translate: Languages,
  documents: FileSearch,
};

interface AssistantOptionsProps {
  assistant: AssistantId;
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
}

export function AssistantOptions({ assistant, values, onChange }: AssistantOptionsProps) {
  const { options } = ASSISTANTS[assistant];
  if (!options.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => (
        <label
          key={option.key}
          className="flex h-9 items-center gap-1 rounded-lg border border-line pl-3 text-sm hover:border-line-strong"
        >
          <span className="text-muted">{option.label}</span>
          <select
            value={values[option.key]}
            onChange={(event) => onChange({ ...values, [option.key]: event.target.value })}
            className="h-9 max-w-44 rounded-lg bg-transparent pl-1 pr-2 font-semibold [&>option]:bg-raised [&>option]:font-normal [&>option]:text-ink"
          >
            {option.choices.map((choice) => (
              <option key={choice.value} value={choice.value}>
                {choice.label}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}

interface StartScreenProps extends AssistantOptionsProps {
  name: string;
  onAssistantChange: (assistant: AssistantId) => void;
  onStarter: (text: string) => void;
  onAttach: () => void;
  composer: React.ReactNode;
  template?: ChatTemplate;
  onEditInstructions: () => void;
}

export function StartScreen({
  name,
  assistant,
  values,
  onChange,
  onAssistantChange,
  onStarter,
  onAttach,
  composer,
  template,
  onEditInstructions,
}: StartScreenProps) {
  const current = ASSISTANTS[assistant];
  const starters = template?.starters ?? current.starters;
  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="mx-auto my-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <h1 className="text-[clamp(1.75rem,4vw,2.5rem)] font-bold leading-tight tracking-[-0.025em]">
          What can we work on, {name.split(" ")[0]}?
        </h1>
        <div
          role="radiogroup"
          aria-label="Assistant"
          className="-mx-4 mt-6 flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
        >
          {ASSISTANT_LIST.map(({ id, name: label }) => {
            const Icon = ASSISTANT_ICONS[id];
            const active = id === assistant;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onAssistantChange(id)}
                className={cn(
                  "flex h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors",
                  active ? "bg-accent-tint text-accent" : "text-muted hover:bg-hover hover:text-ink",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {label}
              </button>
            );
          })}
        </div>
        <p className="mb-3 mt-4 text-sm text-muted">{current.tagline}</p>
        {current.options.length > 0 && (
          <div className="mb-3">
            <AssistantOptions assistant={assistant} values={values} onChange={onChange} />
          </div>
        )}
        {template && (
          <p className="mb-3 rounded-lg bg-accent-tint px-3 py-2 text-sm">
            This chat uses the instructions of the {template.name} example.{" "}
            <button type="button" onClick={onEditInstructions} className="font-semibold text-accent hover:underline">
              Edit them
            </button>
          </p>
        )}
        {composer}
        <div className="mt-4 min-h-36">
          {current.wantsFile && (
            <Button variant="ghost" className="-ml-2" onClick={onAttach}>
              <Paperclip /> Attach a PDF or text file
            </Button>
          )}
          <ul>
            {starters.map((starter) => (
              <li key={starter}>
                <button
                  type="button"
                  onClick={() => onStarter(starter)}
                  className="w-full rounded-lg px-2 py-2 text-left text-[15px] text-muted hover:bg-hover hover:text-ink"
                >
                  {starter}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
