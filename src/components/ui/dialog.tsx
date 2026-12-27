"use client";

import { X } from "lucide-react";
import { Dialog as RadixDialog } from "radix-ui";
import { useState } from "react";
import { errorText } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button, IconButton } from "./button";

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  className?: string;
  children: React.ReactNode;
}

export function Dialog({ open, onOpenChange, title, description, className, children }: DialogProps) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 animate-fade bg-[#0a1430]/50" />
        <RadixDialog.Content
          aria-describedby={description ? undefined : ""}
          className={cn(
            "fixed left-1/2 top-1/2 z-50 flex max-h-[min(88dvh,760px)] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 animate-fade flex-col rounded-2xl bg-raised shadow-pop outline-none",
            className,
          )}
        >
          <div className="flex items-start justify-between gap-4 px-6 pt-5">
            <div>
              <RadixDialog.Title className="text-lg font-bold">{title}</RadixDialog.Title>
              {description && (
                <RadixDialog.Description className="mt-1 text-sm text-muted">{description}</RadixDialog.Description>
              )}
            </div>
            <RadixDialog.Close asChild>
              <IconButton label="Close" size="icon-sm" className="-mr-2">
                <X />
              </IconButton>
            </RadixDialog.Close>
          </div>
          <div className="overflow-y-auto px-6 pb-6 pt-4">{children}</div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

export interface Confirmation {
  title: string;
  description: string;
  /** Names the action, for example "Delete chat". */
  action: string;
  run: () => Promise<unknown>;
}

/** Asks before anything that cannot be undone. */
export function ConfirmDialog({ confirmation, onClose }: { confirmation: Confirmation | null; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!confirmation) return null;

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await confirmation.run();
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={confirmation.title}
      description={confirmation.description}
      className="max-w-md"
    >
      {error && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="danger" loading={busy} onClick={confirm}>
          {confirmation.action}
        </Button>
      </div>
    </Dialog>
  );
}
