import { ASSISTANT_LIST } from "@/lib/assistants";
import { SiteLink } from "./site-link";

const TOOLS = [
  ...ASSISTANT_LIST.map(({ id, name, tagline }) => ({ href: `/chat?assistant=${id}`, name, tagline })),
  { href: "/compare", name: "Compare models", tagline: "One question, several answers, with time and cost" },
];

/** The assistants inside the app. Visitors without an account land on the sign-in page. */
export function ToolList() {
  return (
    <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
      {TOOLS.map(({ href, name, tagline }) => (
        <li key={href} className="border-t border-line">
          <SiteLink href={href} className="group block rounded-lg py-4">
            <span className="block text-[17px] font-bold group-hover:text-accent">{name}</span>
            <span className="block text-muted">{tagline}</span>
          </SiteLink>
        </li>
      ))}
    </ul>
  );
}
