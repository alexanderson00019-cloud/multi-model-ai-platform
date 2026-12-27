"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

interface TabLinksProps {
  label: string;
  tabs: { href: string; label: string }[];
}

/** Tabs that are real pages, so each has its own address. */
export function TabLinks({ label, tabs }: TabLinksProps) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="shrink-0 border-b border-line">
      <ul className="flex gap-1 overflow-x-auto px-3 [scrollbar-width:none] sm:px-4">
        {tabs.map((tab) => {
          const active = pathname === tab.href;
          return (
            <li key={tab.href} className="shrink-0">
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px flex h-11 items-center border-b-2 border-transparent px-2.5 text-sm font-semibold text-muted -outline-offset-2 hover:text-ink",
                  active && "border-accent text-ink",
                )}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
