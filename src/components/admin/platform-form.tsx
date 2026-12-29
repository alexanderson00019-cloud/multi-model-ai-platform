"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, SwitchRow } from "@/components/ui/fields";
import { NumberInput } from "@/components/ui/number-input";
import { PageSection } from "@/components/ui/page";
import { api, errorText } from "@/lib/api";

interface PlatformValues {
  registrationOpen: boolean;
  allowOwnKeys: boolean;
  announcement: string;
  messagesPerMinute: number;
  dailyMessageLimit: number;
  monthlyTokenLimit: number;
  maxUploadMb: number;
  maxFilesPerMessage: number;
  contextTokenBudget: number;
  publicDemos: boolean;
  demoDailyLimit: number;
}

type NumberKey = { [K in keyof PlatformValues]: PlatformValues[K] extends number ? K : never }[keyof PlatformValues];

const LIMITS: { key: NumberKey; label: string; hint: string; min: number; max: number }[] = [
  { key: "messagesPerMinute", label: "Messages per minute", hint: "Per person, always applies.", min: 1, max: 600 },
  { key: "dailyMessageLimit", label: "Messages per day", hint: "0 means no limit.", min: 0, max: 1_000_000 },
  {
    key: "monthlyTokenLimit",
    label: "Tokens per month",
    hint: "In and out together. 0 means no limit.",
    min: 0,
    max: 2_000_000_000,
  },
];

const FILES: typeof LIMITS = [
  {
    key: "maxUploadMb",
    label: "Largest file, in MB",
    hint: "Vercel accepts at most 4 MB per upload.",
    min: 1,
    max: 20,
  },
  { key: "maxFilesPerMessage", label: "Files per message", hint: "", min: 1, max: 20 },
  {
    key: "contextTokenBudget",
    label: "Context budget, in tokens",
    hint: "The most a chat sends with each message. Lower costs less.",
    min: 4_000,
    max: 250_000,
  },
];

const DEMOS: typeof LIMITS = [
  {
    key: "demoDailyLimit",
    label: "Demo replies per day",
    hint: "For all visitors together.",
    min: 1,
    max: 10_000,
  },
];

export function PlatformForm({ initial }: { initial: PlatformValues }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof PlatformValues>(key: K, value: PlatformValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));
  const changes = Object.fromEntries(
    Object.entries(values).filter(([key, value]) => saved[key as keyof PlatformValues] !== value),
  );

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api("PATCH", "/api/admin/settings", changes);
      setSaved(values);
      toast.success("Site settings saved");
      router.refresh();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const numbers = (list: typeof LIMITS) => (
    <div className="grid gap-5 sm:grid-cols-3">
      {list.map(({ key, label, hint, min, max }) => (
        <Field key={key} label={label} hint={hint}>
          {(props) => (
            <NumberInput
              {...props}
              required
              min={min}
              max={max}
              value={values[key]}
              onChange={(value) => set(key, value ?? min)}
            />
          )}
        </Field>
      ))}
    </div>
  );

  return (
    <form onSubmit={submit} className="max-w-3xl">
      <PageSection title="Access">
        <div className="space-y-5">
          <SwitchRow
            label="Open registration"
            hint="When off, only existing accounts can sign in."
            checked={values.registrationOpen}
            onCheckedChange={(checked) => set("registrationOpen", checked)}
          />
          <SwitchRow
            label="Personal API keys"
            hint="Lets people use their own provider keys, without the daily and monthly limits below."
            checked={values.allowOwnKeys}
            onCheckedChange={(checked) => set("allowOwnKeys", checked)}
          />
          <Field label="Announcement" hint="Shown to everyone at the top of the app. Leave empty for none.">
            {(props) => (
              <Input
                {...props}
                maxLength={300}
                value={values.announcement}
                onChange={(event) => set("announcement", event.target.value)}
              />
            )}
          </Field>
        </div>
      </PageSection>
      <PageSection
        title="Usage limits"
        hint="For each person. You can set different daily and monthly limits for one person under Users."
      >
        {numbers(LIMITS)}
      </PageSection>
      <PageSection title="Public website" hint="The example chatbots that visitors see before they sign in.">
        <div className="space-y-5">
          <SwitchRow
            label="Live example chatbots"
            hint="Anyone can chat with them, and the site's API keys pay for it. When off, visitors see sample conversations."
            checked={values.publicDemos}
            onCheckedChange={(checked) => set("publicDemos", checked)}
          />
          {values.publicDemos && numbers(DEMOS)}
        </div>
      </PageSection>
      <PageSection title="Files and context">{numbers(FILES)}</PageSection>
      <Button type="submit" variant="primary" loading={busy} disabled={!Object.keys(changes).length}>
        Save changes
      </Button>
    </form>
  );
}
