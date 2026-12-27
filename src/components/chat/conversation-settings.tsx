"use client";

import { useState } from "react";
import useSWR from "swr";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/fields";
import { errorText, getJson } from "@/lib/api";
import { ASSISTANTS, type AssistantId } from "@/lib/assistants";
import { AssistantOptions } from "./start-screen";

interface SavedPrompt {
  id: string;
  title: string;
  content: string;
}

interface ConversationSettingsProps {
  assistant: AssistantId;
  options: Record<string, string>;
  systemPrompt: string;
  onSave: (value: { systemPrompt: string; assistantOptions: Record<string, string> }) => Promise<void> | void;
  onClose: () => void;
}

export function ConversationSettings({ assistant, options, systemPrompt, onSave, onClose }: ConversationSettingsProps) {
  const [prompt, setPrompt] = useState(systemPrompt);
  const [values, setValues] = useState(options);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { data } = useSWR<{ prompts: SavedPrompt[] }>("/api/prompts", getJson);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSave({ systemPrompt: prompt, assistantOptions: values });
      onClose();
    } catch (caught) {
      setError(errorText(caught));
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Instructions for this chat"
      description="Applies to replies from now on, whichever model you use."
    >
      <div className="space-y-5">
        {ASSISTANTS[assistant].options.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-semibold">{ASSISTANTS[assistant].name}</p>
            <AssistantOptions assistant={assistant} values={values} onChange={setValues} />
          </div>
        )}
        {Boolean(data?.prompts.length) && (
          <Field label="Start from a saved prompt">
            {(props) => (
              <Select
                {...props}
                value=""
                onChange={(event) => {
                  const chosen = data?.prompts.find((item) => item.id === event.target.value);
                  if (chosen) setPrompt(chosen.content);
                }}
              >
                <option value="">Choose a prompt</option>
                {data?.prompts.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="System prompt" hint="Save prompts you reuse in Settings → Prompts." error={error}>
          {(props) => (
            <Textarea
              {...props}
              rows={8}
              maxLength={20_000}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="For example: You are a patient chemistry tutor. Ask one question at a time."
            />
          )}
        </Field>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => void save()}>
            Save
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
