"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/components/app/app-context";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, SwitchRow, Textarea } from "@/components/ui/fields";
import { api, errorText } from "@/lib/api";
import { PROVIDER_IDS, PROVIDERS } from "@/lib/providers";

interface Preferences {
  name: string;
  defaultModelId: string | null;
  customInstructions: string;
  enterToSend: boolean;
  summarizeOverflow: boolean;
}

export function GeneralForm({ email, initial }: { email: string; initial: Preferences }) {
  const { models } = useApp();
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Preferences>(key: K, value: Preferences[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  // Only what changed is sent, so a model that was since removed cannot block saving the rest.
  const changes = Object.fromEntries(
    Object.entries(values).filter(([key, value]) => saved[key as keyof Preferences] !== value),
  );
  const dirty = Object.keys(changes).length > 0;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api("PATCH", "/api/settings", changes);
      setSaved(values);
      toast.success("Settings saved");
      router.refresh();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-7">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name">
          {(props) => (
            <Input
              {...props}
              required
              maxLength={80}
              autoComplete="name"
              value={values.name}
              onChange={(event) => set("name", event.target.value)}
            />
          )}
        </Field>
        <Field label="Email" hint="Your sign-in address cannot be changed here.">
          {(props) => <Input {...props} value={email} readOnly className="bg-sunken text-muted" />}
        </Field>
      </div>

      <Field label="Default model" hint="New chats start with this model.">
        {(props) => (
          <Select
            {...props}
            value={values.defaultModelId ?? ""}
            onChange={(event) => set("defaultModelId", event.target.value || null)}
          >
            <option value="">First available</option>
            {PROVIDER_IDS.map((provider) => {
              const list = models.filter((model) => model.provider === provider);
              return list.length ? (
                <optgroup key={provider} label={PROVIDERS[provider].name}>
                  {list.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.name}
                    </option>
                  ))}
                </optgroup>
              ) : null;
            })}
          </Select>
        )}
      </Field>

      <Field
        label="Custom instructions"
        hint="Added to every chat, whichever model you use. Comparisons leave them out."
      >
        {(props) => (
          <Textarea
            {...props}
            rows={5}
            maxLength={4_000}
            value={values.customInstructions}
            onChange={(event) => set("customInstructions", event.target.value)}
            placeholder="For example: I am a nurse in Leeds. Use British spelling and keep answers short."
          />
        )}
      </Field>

      <div className="space-y-5">
        <SwitchRow
          label="Enter sends the message"
          hint="When off, Enter adds a line and Ctrl or ⌘ + Enter sends."
          checked={values.enterToSend}
          onCheckedChange={(checked) => set("enterToSend", checked)}
        />
        <SwitchRow
          label="Summarize long chats"
          hint="When a chat outgrows what a model can read, older messages are condensed instead of dropped. Uses a few extra tokens."
          checked={values.summarizeOverflow}
          onCheckedChange={(checked) => set("summarizeOverflow", checked)}
        />
      </div>

      <Button type="submit" variant="primary" loading={busy} disabled={!dirty}>
        Save changes
      </Button>
    </form>
  );
}
