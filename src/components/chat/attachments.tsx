"use client";

import { FileText, LoaderCircle, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/components/app/app-context";
import { api, errorText, uploadFile } from "@/lib/api";
import type { AttachmentInfo } from "@/lib/types";
import { formatBytes } from "@/lib/uploads";

interface PendingUpload {
  key: string;
  name: string;
}

export function useAttachments(initial: AttachmentInfo[] = []) {
  const { settings } = useApp();
  const [files, setFiles] = useState(initial);
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const count = useRef(0);
  useEffect(() => {
    count.current = files.length + pending.length;
  }, [files, pending]);

  const add = useCallback(
    async (chosen: File[]) => {
      const room = settings.maxFilesPerMessage - count.current;
      if (chosen.length > room) toast.error(`Attach at most ${settings.maxFilesPerMessage} files per message.`);
      await Promise.all(
        chosen.slice(0, Math.max(0, room)).map(async (file) => {
          if (file.size > settings.maxUploadMb * 1024 * 1024) {
            return void toast.error(
              `${file.name} is ${formatBytes(file.size)}. Files can be at most ${settings.maxUploadMb} MB.`,
            );
          }
          const key = crypto.randomUUID();
          setPending((list) => [...list, { key, name: file.name }]);
          try {
            const uploaded = await uploadFile<AttachmentInfo>(file);
            setFiles((list) => [...list, uploaded]);
          } catch (error) {
            toast.error(errorText(error));
          } finally {
            setPending((list) => list.filter((entry) => entry.key !== key));
          }
        }),
      );
    },
    [settings],
  );

  const remove = useCallback((id: string) => {
    setFiles((list) => list.filter((file) => file.id !== id));
    // Unsent files expire by themselves, so a failure here does no harm.
    api("DELETE", `/api/attachments/${id}`).catch(() => undefined);
  }, []);

  return { files, setFiles, pending, uploading: pending.length > 0, add, remove };
}

function details(file: AttachmentInfo): string {
  if (file.pageCount) return `${file.pageCount} page${file.pageCount === 1 ? "" : "s"}`;
  return formatBytes(file.size);
}

interface AttachmentListProps {
  files: AttachmentInfo[];
  pending?: PendingUpload[];
  onRemove?: (id: string) => void;
}

export function AttachmentList({ files, pending = [], onRemove }: AttachmentListProps) {
  if (!files.length && !pending.length) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {files.map((file) => (
        <li key={file.id} className="relative">
          {file.kind === "image" ? (
            <a href={`/api/attachments/${file.id}`} target="_blank" rel="noopener" title={file.filename}>
              {/* A private, user-only address: the image optimizer cannot fetch it. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/attachments/${file.id}`}
                alt={file.filename}
                className={
                  onRemove
                    ? "size-16 rounded-xl border border-line object-cover"
                    : "max-h-72 max-w-full rounded-xl border border-line"
                }
              />
            </a>
          ) : (
            <a
              href={`/api/attachments/${file.id}`}
              download={file.filename}
              className="flex h-14 max-w-64 items-center gap-2.5 rounded-xl border border-line bg-raised pl-3 pr-4 text-left hover:bg-hover"
            >
              <FileText className="size-5 shrink-0 text-accent" aria-hidden />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold leading-tight">{file.filename}</span>
                <span className="block text-xs text-muted">{details(file)}</span>
              </span>
            </a>
          )}
          {onRemove && (
            <button
              type="button"
              aria-label={`Remove ${file.filename}`}
              onClick={() => onRemove(file.id)}
              className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-ink text-panel"
            >
              <X className="size-3.5" />
            </button>
          )}
        </li>
      ))}
      {pending.map((entry) => (
        <li
          key={entry.key}
          className="flex h-14 max-w-64 items-center gap-2.5 rounded-xl border border-dashed border-line-strong px-3 text-sm text-muted"
        >
          <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden />
          <span className="truncate">Reading {entry.name}</span>
        </li>
      ))}
    </ul>
  );
}
