"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, type Confirmation } from "@/components/ui/dialog";
import { api } from "@/lib/api";

export function ClearErrors() {
  const router = useRouter();
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const ask = (days: number) =>
    setConfirmation({
      title: days ? `Delete errors older than ${days} days?` : "Delete all recorded errors?",
      description: "Usage figures are not affected.",
      action: "Delete errors",
      run: async () => {
        const { deleted } = await api<{ deleted: number }>("DELETE", `/api/admin/errors?olderThanDays=${days}`);
        toast.success(`${deleted} ${deleted === 1 ? "error" : "errors"} deleted`);
        router.refresh();
      },
    });

  return (
    <div className="flex gap-1">
      <Button size="sm" variant="ghost" onClick={() => ask(30)}>
        Delete older than 30 days
      </Button>
      <Button size="sm" variant="ghost" onClick={() => ask(0)}>
        Delete all
      </Button>
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}
