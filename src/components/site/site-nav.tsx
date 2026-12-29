"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { SiteLink } from "./site-link";

const PAGES = [
  { href: "/examples", label: "Examples" },
  { href: "/voice", label: "Voice agents" },
  { href: "/models", label: "Models" },
];

export function SiteNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="max-sm:order-last max-sm:-mx-3 max-sm:w-[calc(100%+1.5rem)]">
      <ul className="flex gap-1">
        {PAGES.map(({ href, label }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <SiteLink
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "block rounded-lg px-3 py-2 text-[15px] font-semibold transition-colors hover:bg-frame-hover",
                  active && "bg-frame-active",
                )}
              >
                {label}
              </SiteLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
