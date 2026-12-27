"use client";

import { Eye, Plus, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import { ProviderFlag } from "@/components/flags";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog, type Confirmation } from "@/components/ui/dialog";
import { Field, Switch } from "@/components/ui/fields";
import { NumberInput } from "@/components/ui/number-input";
import { Status } from "@/components/ui/status";
import { api, errorText } from "@/lib/api";
import { formatCompact, formatPrice } from "@/lib/format";
import { PROVIDERS } from "@/lib/providers";
import type { AdminModel, AdminProvider } from "@/server/admin";
import { ModelDialog } from "./model-dialog";

interface Discovery {
  models: string[];
  latencyMs: number;
}

export function ProviderSection({ provider }: { provider: AdminProvider }) {
  const { name, envVar } = PROVIDERS[provider.id];
  const router = useRouter();
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<{ ok: true; result: Discovery } | { ok: false; message: string } | null>(null);
  const [editing, setEditing] = useState<AdminModel | "new" | null>(null);
  const [connection, setConnection] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const runTest = async () => {
    setTesting(true);
    try {
      setTest({ ok: true, result: await api<Discovery>("GET", `/api/admin/providers/${provider.id}/models`) });
    } catch (error) {
      setTest({ ok: false, message: errorText(error) });
    } finally {
      setTesting(false);
    }
  };

  return (
    <section aria-label={name} className="py-8 first:pt-1">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h2 className="flex items-center gap-2.5 text-lg font-bold">
          <ProviderFlag provider={provider.id} className="size-5" /> {name}
        </h2>
        <LiveSwitch
          label={`${name} enabled`}
          checked={provider.enabled}
          save={(enabled) => api("PATCH", `/api/admin/providers/${provider.id}`, { enabled })}
        />
        <div className="ml-auto flex flex-wrap gap-2">
          <Button size="sm" loading={testing} disabled={!provider.hasKey} onClick={() => void runTest()}>
            Test connection
          </Button>
          <Button size="sm" onClick={() => setConnection(true)}>
            <SlidersHorizontal /> Timeout and retries
          </Button>
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus /> Add model
          </Button>
        </div>
      </div>

      <div className="mt-2 text-sm" aria-live="polite">
        {test ? (
          test.ok ? (
            <Status level="good">
              Connected in {test.result.latencyMs} ms. The key can use {test.result.models.length} models.
            </Status>
          ) : (
            <Status level="critical">{test.message}</Status>
          )
        ) : provider.hasKey ? (
          <Status level="good">A key is set on the server. It is never shown here.</Status>
        ) : (
          <Status level="warning">
            {envVar} is not set on the server. Only people with their own {name} key can use these models.
          </Status>
        )}
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-2xl text-sm">
          <thead className="text-left text-[13px] text-muted">
            <tr>
              <th className="w-14 py-2 font-medium">On</th>
              <th className="py-2 pr-4 font-medium">Model</th>
              <th className="w-28 px-4 py-2 text-right font-medium">Context</th>
              <th className="w-52 px-4 py-2 text-right font-medium">Price in / out per 1M</th>
              <th className="w-44 py-2 pl-4">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {provider.models.map((model) => (
              <tr key={model.id} className="border-t border-line">
                <td className="py-2.5">
                  <LiveSwitch
                    label={`${model.displayName} enabled`}
                    checked={model.enabled}
                    save={(enabled) => api("PATCH", `/api/admin/models/${model.id}`, { enabled })}
                  />
                </td>
                <td className="py-2.5 pr-4">
                  <span className="flex items-center gap-1.5 font-semibold">
                    {model.displayName}
                    {model.supportsVision && <Eye className="size-3.5 text-muted" aria-label="Reads images" />}
                  </span>
                  <code className="font-mono text-[13px] text-muted">{model.apiName}</code>
                </td>
                <td className="px-4 text-right">{formatCompact(model.contextWindow)}</td>
                <td className="whitespace-nowrap px-4 text-right">
                  {formatPrice(model.inputPrice)} / {formatPrice(model.outputPrice)}
                </td>
                <td className="whitespace-nowrap pl-4 text-right">
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Edit ${model.displayName}`}
                    onClick={() => setEditing(model)}
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove ${model.displayName}`}
                    onClick={() =>
                      setConfirmation({
                        title: `Remove ${model.displayName}?`,
                        description:
                          "Chats that used it keep their messages and continue with another model. To hide it for a while, turn it off instead.",
                        action: "Remove model",
                        run: async () => {
                          await api("DELETE", `/api/admin/models/${model.id}`);
                          router.refresh();
                        },
                      })
                    }
                  >
                    Remove
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!provider.models.length && (
          <p className="border-t border-line py-5 text-sm text-muted">No models added yet.</p>
        )}
      </div>

      {editing && (
        <ModelDialog
          provider={provider.id}
          model={editing === "new" ? null : editing}
          available={
            test?.ok ? test.result.models.filter((id) => !provider.models.some((model) => model.apiName === id)) : []
          }
          onClose={() => setEditing(null)}
        />
      )}
      {connection && <ConnectionDialog provider={provider} onClose={() => setConnection(false)} />}
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </section>
  );
}

/** Saves as soon as it is flipped, and flips back if that fails. */
function LiveSwitch({
  label,
  checked,
  save,
}: {
  label: string;
  checked: boolean;
  save: (checked: boolean) => Promise<unknown>;
}) {
  const router = useRouter();
  const [shown, setShown] = useOptimistic(checked);
  const [pending, startTransition] = useTransition();
  return (
    <Switch
      aria-label={label}
      checked={shown}
      disabled={pending}
      onCheckedChange={(next) =>
        startTransition(async () => {
          setShown(next);
          try {
            await save(next);
            router.refresh();
          } catch (error) {
            toast.error(errorText(error));
          }
        })
      }
    />
  );
}

function ConnectionDialog({ provider, onClose }: { provider: AdminProvider; onClose: () => void }) {
  const router = useRouter();
  const [timeout, setTimeoutSeconds] = useState<number | null>(provider.timeoutMs / 1000);
  const [retries, setRetries] = useState<number | null>(provider.maxRetries);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("PATCH", `/api/admin/providers/${provider.id}`, {
        timeoutMs: Math.round((timeout ?? 0) * 1000),
        maxRetries: retries ?? 0,
      });
      router.refresh();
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
      title={`${PROVIDERS[provider.id].name} connection`}
      className="max-w-md"
    >
      <form onSubmit={save} className="space-y-5">
        <Field label="Timeout in seconds" hint="A reply fails after this long without any new text.">
          {(props) => (
            <NumberInput {...props} required min={10} max={270} value={timeout} onChange={setTimeoutSeconds} />
          )}
        </Field>
        <Field
          label="Retries"
          hint="How often a request is repeated when the provider is briefly unavailable."
          error={error}
        >
          {(props) => <NumberInput {...props} required min={0} max={5} value={retries} onChange={setRetries} />}
        </Field>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>
            Save
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
