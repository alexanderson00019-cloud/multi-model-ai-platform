"use client";

import { useSyncExternalStore } from "react";
import { formatRelative } from "@/lib/format";

const never = () => () => undefined;

/** The server does not know the reader's clock or time zone, so it renders the UTC date. */
export function RelativeTime({ iso }: { iso: string }) {
  const onClient = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  return (
    <time
      dateTime={iso}
      title={onClient ? new Date(iso).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" }) : undefined}
    >
      {onClient ? formatRelative(iso) : iso.slice(0, 10)}
    </time>
  );
}
