"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const isVoice = (path: string) => path === "/voice" || path.startsWith("/voice#");

/**
 * The voice page may use the microphone and talk to ElevenLabs, and no other
 * page may. A browser fixes those permissions when a document loads, so the way
 * in and out of that page is a full load instead of a client-side transition.
 */
export function SiteLink({ href, ...props }: Omit<React.ComponentProps<"a">, "href"> & { href: string }) {
  const pathname = usePathname();
  if (isVoice(href) !== isVoice(pathname)) return <a href={href} {...props} />;
  return <Link href={href} {...props} />;
}
