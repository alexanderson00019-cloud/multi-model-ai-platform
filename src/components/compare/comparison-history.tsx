"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ProviderFlag } from "@/components/flags";
import { IconButton } from "@/components/ui/button";
import { ConfirmDialog, type Confirmation } from "@/components/ui/dialog";
import { RelativeTime } from "@/components/ui/relative-time";
import { api } from "@/lib/api";
import type { ComparisonSummary } from "@/lib/types";

export function ComparisonHistory({ comparisons }: { comparisons: ComparisonSummary[] }) {
  const router = useRouter();
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  if (!comparisons.length) return <p className="text-sm text-muted">Your comparisons will be saved here.</p>;
  return (
    <>
      <ul className="-mx-3">
        {comparisons.map((comparison) => (
          <li key={comparison.id} className="group flex items-center gap-1 rounded-xl hover:bg-hover">
            <Link
              href={`/compare/${comparison.id}`}
              className="flex min-w-0 flex-1 items-center gap-4 rounded-xl px-3 py-2.5"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{comparison.prompt}</span>
                <span className="block truncate text-[13px] text-muted">
                  <RelativeTime iso={comparison.createdAt} /> ·{" "}
                  {comparison.entries.map((entry) => entry.modelName).join(", ")}
                </span>
              </span>
              <span className="flex gap-1.5 max-sm:hidden">
                {comparison.entries.map((entry, index) => (
                  <ProviderFlag key={index} provider={entry.provider} />
                ))}
              </span>
            </Link>
            <IconButton
              label="Delete comparison"
              size="icon-sm"
              className="mr-2 [@media(hover:hover)]:opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
              onClick={() =>
                setConfirmation({
                  title: "Delete this comparison?",
                  description: "The answers will be deleted. Chats you continued from it stay.",
                  action: "Delete comparison",
                  run: async () => {
                    await api("DELETE", `/api/compare/${comparison.id}`);
                    router.refresh();
                  },
                })
              }
            >
              <Trash2 />
            </IconButton>
          </li>
        ))}
      </ul>
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </>
  );
}
