import { ProviderFlag } from "@/components/flags";
import { ExampleBrowser } from "@/components/site/example-browser";
import { Panel, Section, textLink } from "@/components/site/section";
import { SignalFlag, type Signal } from "@/components/site/signal-flag";
import { SiteLink } from "@/components/site/site-link";
import { ToolList } from "@/components/site/tool-list";
import { Transcript } from "@/components/site/transcript";
import { Button } from "@/components/ui/button";
import { PROVIDERS } from "@/lib/providers";
import { VOICE_AGENTS } from "@/lib/voice-agents";
import { publicModels, voiceLines } from "@/server/showcase";
import { currentUser } from "@/server/session";

const NAME: Signal[] = ["P", "A", "R", "L", "E", "Y"];

export default async function HomePage() {
  const [user, models] = await Promise.all([currentUser(), publicModels()]);
  const receptionist = VOICE_AGENTS.find((agent) => agent.id === "clinic")!;
  const canCall = Object.keys(voiceLines()).length > 0;

  return (
    <>
      <div className="on-frame mx-auto max-w-6xl px-5 pb-12 pt-6 sm:px-8 sm:pb-16 sm:pt-10">
        {/* The name in signal flags, the way a ship would fly it. */}
        <div className="grid grid-cols-6 gap-2 sm:gap-4" aria-hidden>
          {NAME.map((letter, index) => (
            <SignalFlag
              key={letter}
              letter={letter}
              className="w-full animate-rise [animation-fill-mode:backwards]"
              style={{ animationDelay: `${index * 70}ms` }}
            />
          ))}
        </div>
        <div className="mt-8 grid items-end gap-x-12 gap-y-5 sm:mt-12 lg:grid-cols-[1.35fr_1fr]">
          <h1 className="text-[clamp(2.4rem,6.4vw,4.25rem)] font-bold leading-[1.02] tracking-[-0.04em]">
            Chatbots, voice agents and AI models in one place
          </h1>
          <div>
            <p className="text-lg text-frame-muted">
              Parley is a web app for working with OpenAI, Google Gemini and DeepSeek. See what it can do for a shop, a
              clinic or a studio, then set up your own.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button asChild className="h-11 border-0 bg-signal px-5 text-[15px] text-[#12151c] hover:bg-[#ffd560]">
                <SiteLink href="/examples">See the examples</SiteLink>
              </Button>
              <Button asChild variant="frame" className="h-11 px-5 text-[15px] ring-1 ring-frame-line">
                {user ? (
                  <SiteLink href="/chat">Open Parley</SiteLink>
                ) : (
                  <SiteLink href="/register">Create account</SiteLink>
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>

      <Panel>
        <Section
          flag="C"
          title="Chatbots that know one job well"
          lead="Each example has its own facts and rules. Pick a business and read how it answers."
        >
          <ExampleBrowser />
        </Section>

        <Section
          flag="K"
          title="Voice agents that pick up the phone"
          lead="They listen, answer out loud and keep to what they know, in your browser."
        >
          <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr]">
            <div className="space-y-6">
              {VOICE_AGENTS.map((agent) => (
                <div key={agent.id}>
                  <h3 className="text-lg font-bold">{agent.name}</h3>
                  <p className="mt-1 text-muted">{agent.summary}</p>
                </div>
              ))}
              <Button asChild variant="primary">
                <SiteLink href="/voice">{canCall ? "Call a voice agent" : "See the voice agents"}</SiteLink>
              </Button>
            </div>
            <div className="rounded-2xl border border-line p-5 sm:p-7">
              <Transcript
                turns={receptionist.sample}
                speaker={receptionist.name}
                label={`Sample call with ${receptionist.name}`}
              />
            </div>
          </div>
        </Section>

        <Section flag="T" title="Tools for everyday work" lead="Ready to use as soon as you have an account.">
          <ToolList />
        </Section>

        {models.length > 0 && (
          <Section
            flag="M"
            title="Models from three makers"
            lead="Switch in the middle of a chat, or put their answers next to each other."
          >
            <dl className="grid gap-x-8 gap-y-7 sm:grid-cols-3">
              {models.map((group) => (
                <div key={group.provider}>
                  <dt className="flex items-center gap-2.5 text-lg font-bold">
                    <ProviderFlag provider={group.provider} className="size-6 rounded-md" />
                    {PROVIDERS[group.provider].name}
                  </dt>
                  {group.models.map((model) => (
                    <dd key={model.id} className="mt-2 text-muted">
                      {model.name}
                    </dd>
                  ))}
                </div>
              ))}
            </dl>
            <p className="mt-7">
              <SiteLink href="/models" className={textLink}>
                Compare what they do and cost
              </SiteLink>
            </p>
          </Section>
        )}
      </Panel>
    </>
  );
}
