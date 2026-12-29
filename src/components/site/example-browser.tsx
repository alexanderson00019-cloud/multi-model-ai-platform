"use client";

import { Tabs } from "radix-ui";
import { useSyncExternalStore } from "react";
import { EXAMPLES } from "@/lib/examples";
import { SiteLink } from "./site-link";
import { textLink } from "./section";
import { Transcript } from "./transcript";

const WIDE = "(min-width: 64rem)";
const subscribe = (listener: () => void) => {
  const media = matchMedia(WIDE);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
};

/** Pick a business on one side, read a conversation on the other. */
export function ExampleBrowser() {
  // Decides which arrow keys move between the tabs.
  const wide = useSyncExternalStore(
    subscribe,
    () => matchMedia(WIDE).matches,
    () => true,
  );
  return (
    <Tabs.Root
      defaultValue={EXAMPLES[0].slug}
      orientation={wide ? "vertical" : "horizontal"}
      className="grid gap-5 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:gap-8"
    >
      <Tabs.List
        aria-label="Example chatbots"
        className="-mx-2 flex gap-1 overflow-x-auto px-2 pb-1 [scrollbar-width:none] lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0"
      >
        {EXAMPLES.map((example) => (
          <Tabs.Trigger
            key={example.slug}
            value={example.slug}
            className="shrink-0 rounded-xl px-3 py-2 text-left lg:px-4 lg:py-2.5 transition-colors hover:bg-hover data-[state=active]:bg-accent-tint"
          >
            <span className="block font-semibold">{example.name}</span>
            <span className="block text-sm text-muted">{example.job}</span>
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {EXAMPLES.map((example) => (
        <Tabs.Content
          key={example.slug}
          value={example.slug}
          className="flex min-w-0 flex-col rounded-2xl border border-line p-5 sm:p-7 lg:min-h-[27rem]"
        >
          <Transcript
            turns={example.sample}
            speaker={example.name}
            label={`Sample conversation with ${example.name}`}
          />
          <p className="mt-auto pt-7 text-sm text-muted">
            <SiteLink href={`/examples/${example.slug}`} className={textLink}>
              Open the {example.name} example
            </SiteLink>
          </p>
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
