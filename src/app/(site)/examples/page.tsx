import type { Metadata } from "next";
import { PageIntro, Panel, Section, textLink } from "@/components/site/section";
import { SiteLink } from "@/components/site/site-link";
import { ToolList } from "@/components/site/tool-list";
import { EXAMPLES } from "@/lib/examples";
import { VOICE_AGENTS } from "@/lib/voice-agents";

export const metadata: Metadata = {
  title: "Examples",
  description: "Example chatbots, voice agents and AI tools built with Parley.",
};

const PARTS = [
  { href: "#chatbots", label: "Chatbots" },
  { href: "#voice", label: "Voice agents" },
  { href: "#tools", label: "AI tools" },
];

export default function ExamplesPage() {
  return (
    <>
      <PageIntro title="Examples to try and take apart">
        <p>Every chatbot here shows the facts and rules behind it, so you can copy one and make it yours.</p>
        <nav aria-label="On this page" className="-ml-3 mt-5">
          <ul className="flex flex-wrap gap-1 text-[15px] font-semibold text-frame-ink">
            {PARTS.map((part) => (
              <li key={part.href}>
                <a href={part.href} className="block rounded-lg px-3 py-2 hover:bg-frame-hover">
                  {part.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </PageIntro>
      <Panel>
        <Section
          id="chatbots"
          flag="C"
          title="Chatbots"
          lead="Six made-up businesses, each with a different kind of conversation."
        >
          <ul className="grid gap-5 sm:grid-cols-2">
            {EXAMPLES.map((example) => (
              <li key={example.slug}>
                <SiteLink
                  href={`/examples/${example.slug}`}
                  className="group flex h-full flex-col rounded-2xl border border-line p-5 transition-colors hover:border-line-strong hover:bg-hover sm:p-6"
                >
                  <h3 className="text-xl font-bold group-hover:text-accent">{example.name}</h3>
                  <p className="text-sm text-muted">{example.job}</p>
                  <p className="mt-3">{example.summary}</p>
                  <p className="mt-2 text-muted">{example.shows}</p>
                </SiteLink>
              </li>
            ))}
          </ul>
        </Section>
        <Section id="voice" flag="K" title="Voice agents" lead="The same idea, spoken. They run on ElevenLabs.">
          <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {VOICE_AGENTS.map((agent) => (
              <div key={agent.id}>
                <dt className="text-xl font-bold">{agent.name}</dt>
                <dd className="mt-1 text-muted">{agent.summary}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6">
            <SiteLink href="/voice" className={textLink}>
              Go to the voice agents
            </SiteLink>
          </p>
        </Section>
        <Section id="tools" flag="T" title="AI tools" lead="These are part of the app and open after you sign in.">
          <ToolList />
        </Section>
      </Panel>
    </>
  );
}
