"use client";

import { ExternalLink } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ProviderFlag } from "@/components/flags";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, type Confirmation } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/fields";
import { api, errorText } from "@/lib/api";
import { PROVIDERS, type ProviderId } from "@/lib/providers";

interface KeyFormProps {
  provider: ProviderId;
  /** Last four characters of the saved key. */
  hint: string | null;
  /** The site has its own key for this provider. */
  shared: boolean;
  enabled: boolean;
}

export function KeyForm({ provider, hint, shared, enabled }: KeyFormProps) {
  const { name, keyPage } = PROVIDERS[provider];
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const status = !enabled
    ? "Turned off on this site at the moment."
    : hint
      ? `Using your key ending in ${hint}.`
      : shared
        ? "Using this site’s key. Add your own to use it instead."
        : "Not available until you add a key.";

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("PUT", `/api/keys/${provider}`, { apiKey: value.trim() });
      setValue("");
      toast.success(`${name} key saved`);
      router.refresh();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save}>
      <h2 className="flex items-center gap-2.5 font-bold">
        <ProviderFlag provider={provider} className="size-5" />
        {name}
      </h2>
      <p className="mt-1 text-sm text-muted">{status}</p>
      <div className="mt-3 flex items-start gap-2">
        <Field label={hint ? "Replace key" : "API key"} error={error} className="min-w-0 flex-1 [&>label]:sr-only">
          {(props) => (
            <Input
              {...props}
              type="password"
              autoComplete="off"
              spellCheck={false}
              maxLength={300}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder={hint ? "Enter a new key to replace it" : `Your ${name} API key`}
              className="font-mono text-sm placeholder:font-sans"
            />
          )}
        </Field>
        <Button type="submit" variant="primary" loading={busy} disabled={!value.trim()}>
          Check and save
        </Button>
      </div>
      <div className="mt-2 flex gap-5 text-sm font-semibold">
        <a
          href={keyPage}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 text-accent hover:underline"
        >
          Get a key from {name} <ExternalLink className="size-3.5" aria-hidden />
        </a>
        {hint && (
          <button
            type="button"
            className="text-danger hover:underline"
            onClick={() =>
              setConfirmation({
                title: `Remove your ${name} key?`,
                description: shared
                  ? "Your chats will use this site’s key again, with its limits."
                  : `You will not be able to use ${name} models until you add a key again.`,
                action: "Remove key",
                run: async () => {
                  await api("DELETE", `/api/keys/${provider}`);
                  router.refresh();
                },
              })
            }
          >
            Remove key
          </button>
        )}
      </div>
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </form>
  );
}
