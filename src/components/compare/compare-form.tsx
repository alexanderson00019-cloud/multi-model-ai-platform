"use client";

import { Paperclip, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { AttachmentList, useAttachments } from "@/components/chat/attachments";
import { ModelPicker } from "@/components/chat/model-picker";
import { useApp } from "@/components/app/app-context";
import { Button, IconButton } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/fields";
import { api, errorText } from "@/lib/api";
import { PROVIDER_IDS } from "@/lib/providers";
import type { AttachmentInfo, ModelInfo } from "@/lib/types";
import { UPLOAD_ACCEPT } from "@/lib/uploads";
import { queueRun } from "./use-comparison";

const MAX_MODELS = 4;

export interface ComparisonDraft {
  prompt: string;
  systemPrompt: string;
  modelIds: string[];
  attachments: AttachmentInfo[];
}

/** One model from each provider makes the most useful first comparison. */
function defaultModels(models: ModelInfo[]): string[] {
  const oneEach = PROVIDER_IDS.flatMap((provider) => models.find((model) => model.provider === provider)?.id ?? []);
  const rest = models.map((model) => model.id).filter((id) => !oneEach.includes(id));
  return oneEach.length >= 2 ? oneEach : [...oneEach, ...rest].slice(0, 2);
}

export function CompareForm({ draft }: { draft: ComparisonDraft | null }) {
  const { models } = useApp();
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const attachments = useAttachments(draft?.attachments);
  const [prompt, setPrompt] = useState(draft?.prompt ?? "");
  const [systemPrompt, setSystemPrompt] = useState(draft?.systemPrompt ?? "");
  const [chosen, setChosen] = useState(() => {
    const stillThere = draft?.modelIds.filter((id) => models.some((model) => model.id === id)) ?? [];
    return stillThere.length >= 2 ? stillThere : defaultModels(models);
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (models.length < 2) {
    return (
      <p className="rounded-xl bg-sunken p-5 text-sm">
        Comparing needs at least two models, and {models.length ? "only one is" : "none are"} available to you.{" "}
        <Link href="/settings/keys" className="font-semibold text-accent underline underline-offset-2">
          Add an API key
        </Link>{" "}
        to unlock more.
      </p>
    );
  }

  const hasImages = attachments.files.some((file) => file.kind === "image");
  const blind = hasImages ? models.find((model) => chosen.includes(model.id) && !model.supportsVision) : undefined;
  const next = models.find((model) => !chosen.includes(model.id) && (!hasImages || model.supportsVision));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { id } = await api<{ id: string }>("POST", "/api/compare", {
        prompt,
        systemPrompt,
        modelIds: chosen,
        attachmentIds: attachments.files.map((file) => file.id),
      });
      queueRun(id);
      router.push(`/compare/${id}`);
    } catch (caught) {
      setError(errorText(caught));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="Prompt">
        {(props) => (
          <Textarea
            {...props}
            autoFocus
            rows={5}
            maxLength={100_000}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) event.currentTarget.form?.requestSubmit();
            }}
            placeholder="Every model gets exactly this prompt."
            className="text-base"
          />
        )}
      </Field>

      <AttachmentList files={attachments.files} pending={attachments.pending} onRemove={attachments.remove} />

      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">Models</legend>
        <ul className="flex flex-wrap items-center gap-2">
          {chosen.map((id, index) => (
            <li key={id} className="flex items-center rounded-xl border border-line-strong pr-1">
              <ModelPicker
                value={id}
                exclude={chosen}
                needsVision={hasImages}
                onChange={(modelId) =>
                  setChosen((list) => list.map((current, position) => (position === index ? modelId : current)))
                }
                className="h-10 rounded-xl"
              />
              {chosen.length > 2 && (
                <IconButton
                  label={`Remove ${models.find((model) => model.id === id)?.name ?? "model"}`}
                  size="icon-sm"
                  onClick={() => setChosen((list) => list.filter((current) => current !== id))}
                >
                  <X />
                </IconButton>
              )}
            </li>
          ))}
          {chosen.length < MAX_MODELS && next && (
            <li>
              <Button variant="ghost" onClick={() => setChosen((list) => [...list, next.id])}>
                <Plus /> Add a model
              </Button>
            </li>
          )}
        </ul>
        {blind && (
          <p className="mt-2 text-[13px] text-danger">{blind.name} cannot read images. Swap it or remove the image.</p>
        )}
      </fieldset>

      <details open={Boolean(systemPrompt)} className="text-sm">
        <summary className="w-fit rounded-md py-1 font-semibold text-muted hover:text-ink">
          System prompt (optional)
        </summary>
        <Textarea
          aria-label="System prompt"
          rows={4}
          maxLength={20_000}
          value={systemPrompt}
          onChange={(event) => setSystemPrompt(event.target.value)}
          placeholder="For example: Answer in at most three sentences."
          className="mt-2"
        />
      </details>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex items-center gap-2">
        <Button
          type="submit"
          variant="primary"
          loading={busy}
          disabled={!prompt.trim() || Boolean(blind) || attachments.uploading}
        >
          Compare {chosen.length} models
        </Button>
        <input
          ref={fileInput}
          type="file"
          multiple
          accept={UPLOAD_ACCEPT}
          className="hidden"
          aria-label="Attach files"
          onChange={(event) => {
            void attachments.add([...(event.target.files ?? [])]);
            event.target.value = "";
          }}
        />
        <Button variant="ghost" onClick={() => fileInput.current?.click()}>
          <Paperclip /> Attach files
        </Button>
      </div>
    </form>
  );
}
