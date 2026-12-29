import type { Metadata } from "next";
import { PageIntro, Panel, Section } from "@/components/site/section";
import { VoiceLines } from "@/components/site/voice-lines";
import { MAX_CALL_SECONDS } from "@/lib/voice-agents";
import { voiceLines } from "@/server/showcase";

export const metadata: Metadata = {
  title: "Voice agents",
  description: "Talk to example voice agents in your browser.",
};

export default function VoicePage() {
  const lines = voiceLines();
  const open = Object.keys(lines).length > 0;
  return (
    <>
      <PageIntro title={open ? "Call a voice agent" : "Voice agents"}>
        <p>
          {open
            ? "Allow the microphone, say hello and interrupt whenever you like. Headphones help."
            : "They answer the phone, ask the right questions and keep to what they know."}
        </p>
      </PageIntro>
      <Panel>
        <Section
          flag="K"
          title="Two lines, two jobs"
          lead={
            open
              ? `Calls end after ${MAX_CALL_SECONDS / 60} minutes. Your voice goes to ElevenLabs, which runs the agents.`
              : "The lines are closed on this site right now, so here is how a call should sound."
          }
        >
          <VoiceLines lines={lines} />
        </Section>
      </Panel>
    </>
  );
}
