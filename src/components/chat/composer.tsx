"use client";

import { ArrowUp, Brain, Paperclip, Square } from "lucide-react";
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { IconButton } from "@/components/ui/button";
import { effortLabel } from "@/lib/providers";
import type { AttachmentInfo, ModelInfo } from "@/lib/types";
import { UPLOAD_ACCEPT } from "@/lib/uploads";
import { cn } from "@/lib/utils";
import { AttachmentList, useAttachments } from "./attachments";

export interface ComposerHandle {
  setText: (text: string) => void;
  focus: () => void;
  openFiles: () => void;
}

interface ComposerProps {
  ref?: React.Ref<ComposerHandle>;
  model: ModelInfo | undefined;
  effort: string | null;
  onEffortChange: (effort: string | null) => void;
  placeholder: string;
  busy: boolean;
  /** Rejecting puts the text and files back so nothing is lost. */
  onSend: (content: string, attachments: AttachmentInfo[]) => Promise<void>;
  onStop: () => void;
  onImagesChange?: (hasImages: boolean) => void;
}

export function Composer({
  ref,
  model,
  effort,
  onEffortChange,
  placeholder,
  busy,
  onSend,
  onStop,
  onImagesChange,
}: ComposerProps) {
  const { settings } = useApp();
  const [text, setText] = useState("");
  const [dragging, setDragging] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const attachments = useAttachments();
  const { files, setFiles } = attachments;

  useImperativeHandle(
    ref,
    () => ({
      setText: (value) => {
        setText(value);
        requestAnimationFrame(() => {
          area.current?.focus();
          area.current?.setSelectionRange(value.length, value.length);
        });
      },
      focus: () => area.current?.focus(),
      openFiles: () => picker.current?.click(),
    }),
    [],
  );

  useEffect(() => {
    const element = area.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 260)}px`;
  }, [text]);

  const hasImages = files.some((file) => file.kind === "image");
  useEffect(() => onImagesChange?.(hasImages), [hasImages, onImagesChange]);

  const blind = hasImages && model && !model.supportsVision;
  const canSend =
    Boolean(model) && !busy && !blind && !attachments.uploading && (text.trim().length > 0 || files.length > 0);

  const submit = useCallback(async () => {
    if (!canSend) return;
    const draft = { text, files };
    setText("");
    setFiles([]);
    try {
      await onSend(draft.text, draft.files);
    } catch {
      setText((current) => current || draft.text);
      setFiles((current) => (current.length ? current : draft.files));
    }
  }, [canSend, text, files, onSend, setFiles]);

  return (
    <div
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        void attachments.add([...event.dataTransfer.files]);
      }}
      className={cn(
        "rounded-2xl border border-line-strong bg-raised transition-[border-color,box-shadow] focus-within:border-accent focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_18%,transparent)]",
        dragging && "border-accent bg-accent-tint",
      )}
    >
      {(files.length > 0 || attachments.pending.length > 0) && (
        <div className="px-3 pt-3">
          <AttachmentList files={files} pending={attachments.pending} onRemove={attachments.remove} />
        </div>
      )}
      <textarea
        ref={area}
        value={text}
        rows={1}
        aria-label="Message"
        placeholder={dragging ? "Drop files to attach them" : placeholder}
        onChange={(event) => setText(event.target.value)}
        onPaste={(event) => {
          const pasted = [...event.clipboardData.files];
          if (pasted.length) {
            event.preventDefault();
            void attachments.add(pasted);
          }
        }}
        onKeyDown={(event) => {
          // Enter also confirms a word in Chinese, Japanese and Korean input.
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          const command = event.metaKey || event.ctrlKey;
          if (command || (settings.enterToSend && !event.shiftKey)) {
            event.preventDefault();
            void submit();
          }
        }}
        className="block max-h-65 w-full resize-none bg-transparent px-4 pb-1 pt-3.5 text-base leading-relaxed outline-none placeholder:text-muted"
      />
      <div className="flex items-center gap-1 p-2">
        <input
          ref={picker}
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
        <IconButton label="Attach images, PDFs or text files" side="top" onClick={() => picker.current?.click()}>
          <Paperclip />
        </IconButton>
        {model && model.efforts.length > 0 && (
          <label className="flex h-9 items-center gap-1.5 rounded-lg pl-2.5 text-[13px] font-medium text-muted hover:bg-hover hover:text-ink">
            <Brain className="size-4" aria-hidden />
            <span className="sr-only">Thinking level</span>
            <select
              value={effort && model.efforts.includes(effort) ? effort : ""}
              onChange={(event) => onEffortChange(event.target.value || null)}
              title="How long the model thinks before it answers"
              className="h-9 rounded-lg bg-transparent pr-1 outline-offset-0 [&>option]:bg-raised [&>option]:text-ink"
            >
              <option value="">
                Default{model.defaultEffort ? ` (${effortLabel(model.defaultEffort).toLowerCase()})` : ""}
              </option>
              {model.efforts.map((level) => (
                <option key={level} value={level}>
                  {effortLabel(level)}
                </option>
              ))}
            </select>
          </label>
        )}
        <span className="min-w-0 flex-1 truncate px-1 text-right text-[13px] text-danger" role="status">
          {blind ? `${model.name} cannot read images` : ""}
        </span>
        {busy ? (
          <IconButton
            label="Stop"
            side="top"
            onClick={onStop}
            className="bg-ink text-panel hover:bg-ink hover:text-panel"
          >
            <Square className="!size-3.5 fill-current" />
          </IconButton>
        ) : (
          <IconButton
            label="Send"
            side="top"
            disabled={!canSend}
            onClick={() => void submit()}
            className="bg-action text-white hover:bg-action-hover hover:text-white disabled:bg-line disabled:text-muted disabled:opacity-100"
          >
            <ArrowUp className="!size-5" />
          </IconButton>
        )}
      </div>
    </div>
  );
}
