"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, SwitchRow } from "@/components/ui/fields";
import { NumberInput } from "@/components/ui/number-input";
import { api, errorText } from "@/lib/api";
import { EFFORT_LEVELS, effortLabel, PROVIDERS, type ProviderId } from "@/lib/providers";
import type { AdminModel } from "@/server/admin";

type Values = Omit<AdminModel, "id">;
type NumberKey = "sortOrder" | "contextWindow" | "maxOutputTokens" | "inputPrice" | "cachedInputPrice" | "outputPrice";

const blank = (providerId: ProviderId): Values => ({
  providerId,
  apiName: "",
  displayName: "",
  description: "",
  enabled: true,
  sortOrder: 100,
  supportsVision: false,
  efforts: [],
  defaultEffort: null,
  temperature: null,
  contextWindow: 128_000,
  maxOutputTokens: 8_192,
  inputPrice: 0,
  cachedInputPrice: 0,
  outputPrice: 0,
});

interface ModelDialogProps {
  provider: ProviderId;
  /** Null adds a new model. */
  model: AdminModel | null;
  /** IDs the provider reported that are not in the list yet. */
  available: string[];
  onClose: () => void;
}

export function ModelDialog({ provider, model, available, onClose }: ModelDialogProps) {
  const router = useRouter();
  const listId = useId();
  const [values, setValues] = useState<Values>(model ?? blank(provider));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Values>(key: K, value: Values[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const body = {
      displayName: values.displayName,
      description: values.description,
      enabled: values.enabled,
      sortOrder: values.sortOrder,
      supportsVision: values.supportsVision,
      efforts: values.efforts,
      defaultEffort: values.defaultEffort,
      temperature: values.temperature,
      contextWindow: values.contextWindow,
      maxOutputTokens: values.maxOutputTokens,
      inputPrice: values.inputPrice,
      cachedInputPrice: values.cachedInputPrice,
      outputPrice: values.outputPrice,
    };
    try {
      if (model) await api("PATCH", `/api/admin/models/${model.id}`, body);
      else await api("POST", "/api/admin/models", { ...body, providerId: provider, apiName: values.apiName });
      router.refresh();
      onClose();
    } catch (caught) {
      setError(errorText(caught));
      setBusy(false);
    }
  };

  const number = (
    key: NumberKey,
    label: string,
    options: { min: number; max: number; step?: number | "any"; hint?: string },
  ) => (
    <Field label={label} hint={options.hint}>
      {(props) => (
        <NumberInput
          {...props}
          required
          min={options.min}
          max={options.max}
          step={options.step ?? 1}
          value={values[key]}
          onChange={(value) => set(key, value ?? 0)}
        />
      )}
    </Field>
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={
        model
          ? `Edit ${model.displayName}`
          : `Add ${/^[aeio]/i.test(PROVIDERS[provider].name) ? "an" : "a"} ${PROVIDERS[provider].name} model`
      }
      className="max-w-xl"
    >
      <form onSubmit={save} className="space-y-5">
        {!model && (
          <Field
            label="Model ID"
            hint={
              available.length
                ? "Pick from the list or type the exact ID."
                : "The exact ID from the provider. Run “Test connection” first to pick from a list."
            }
          >
            {(props) => (
              <>
                <Input
                  {...props}
                  required
                  maxLength={120}
                  list={listId}
                  autoComplete="off"
                  spellCheck={false}
                  className="font-mono text-sm"
                  value={values.apiName}
                  onChange={(event) => set("apiName", event.target.value)}
                />
                <datalist id={listId}>
                  {available.map((id) => (
                    <option key={id} value={id} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
        )}
        <Field label="Name">
          {(props) => (
            <Input
              {...props}
              required
              maxLength={80}
              value={values.displayName}
              onChange={(event) => set("displayName", event.target.value)}
            />
          )}
        </Field>
        <Field label="Description" hint="One line in the model menu that helps people choose.">
          {(props) => (
            <Input
              {...props}
              maxLength={300}
              value={values.description}
              onChange={(event) => set("description", event.target.value)}
            />
          )}
        </Field>
        <SwitchRow
          label="Reads images"
          checked={values.supportsVision}
          onCheckedChange={(checked) => set("supportsVision", checked)}
        />

        <fieldset>
          <legend className="text-sm font-semibold">Thinking levels</legend>
          <p className="text-[13px] text-muted">
            Tick only the levels this model accepts. None means it has no such setting.
          </p>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {EFFORT_LEVELS.map((level) => (
              <label key={level} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-(--action)"
                  checked={values.efforts.includes(level)}
                  onChange={(event) => {
                    const efforts = EFFORT_LEVELS.filter((item) =>
                      item === level ? event.target.checked : values.efforts.includes(item),
                    );
                    set("efforts", efforts);
                    if (values.defaultEffort && !efforts.includes(values.defaultEffort)) set("defaultEffort", null);
                  }}
                />
                {effortLabel(level)}
              </label>
            ))}
          </div>
        </fieldset>
        {values.efforts.length > 0 && (
          <Field label="Default thinking level">
            {(props) => (
              <Select
                {...props}
                value={values.defaultEffort ?? ""}
                onChange={(event) => set("defaultEffort", event.target.value || null)}
              >
                <option value="">Let the provider decide</option>
                {values.efforts.map((level) => (
                  <option key={level} value={level}>
                    {effortLabel(level)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          {number("contextWindow", "Context window, in tokens", { min: 1_000, max: 20_000_000 })}
          {number("maxOutputTokens", "Longest reply, in tokens", { min: 256, max: 1_000_000 })}
          <Field label="Temperature" hint="Leave empty for the provider’s default.">
            {(props) => (
              <NumberInput
                {...props}
                min={0}
                max={2}
                step={0.1}
                value={values.temperature}
                onChange={(value) => set("temperature", value)}
              />
            )}
          </Field>
          {number("sortOrder", "Position", { min: 0, max: 10_000, hint: "Lower comes first." })}
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Price in US dollars per million tokens</legend>
          <div className="grid gap-5 sm:grid-cols-3">
            {number("inputPrice", "In", { min: 0, max: 100_000, step: "any" })}
            {number("cachedInputPrice", "In, cached", { min: 0, max: 100_000, step: "any" })}
            {number("outputPrice", "Out", { min: 0, max: 100_000, step: "any" })}
          </div>
        </fieldset>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>
            {model ? "Save changes" : "Add model"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
