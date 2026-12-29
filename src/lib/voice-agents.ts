import type { ExampleTurn } from "./examples";

export const VOICE_AGENT_IDS = ["guide", "clinic"] as const;
export type VoiceAgentId = (typeof VOICE_AGENT_IDS)[number];

export interface VoiceAgent {
  id: VoiceAgentId;
  name: string;
  job: string;
  summary: string;
  tryAsking: string[];
  /** Written by hand to show the intended behaviour. */
  sample: ExampleTurn[];
}

/** The agents themselves live in ElevenLabs. Their addresses come from the environment. */
export const VOICE_AGENTS: VoiceAgent[] = [
  {
    id: "guide",
    name: "Parley guide",
    job: "Product questions",
    summary: "Explains what Parley does and where to find things on this site.",
    tryAsking: ["What can Parley do?", "Which AI models does it use?", "Could it answer my customers?"],
    sample: [
      { role: "assistant", text: "Hi, I'm the Parley guide. Ask me what Parley does." },
      { role: "user", text: "Can I use more than one AI model?" },
      {
        role: "assistant",
        text: "Yes. You can switch between OpenAI, Gemini and DeepSeek in the middle of a chat, or ask several at once and compare. What would you use it for?",
      },
    ],
  },
  {
    id: "clinic",
    name: "Brightwater Dental",
    job: "Phone reception",
    summary: "Answers the phone of a made-up dental clinic and takes booking requests.",
    tryAsking: ["How much is a cleaning?", "I'd like to come in on Thursday", "Are you open at the weekend?"],
    sample: [
      { role: "assistant", text: "Brightwater Dental, hello! This is a demo line. How can I help?" },
      { role: "user", text: "Hi, what does a cleaning cost?" },
      {
        role: "assistant",
        text: "A cleaning is seventy dollars and takes forty-five minutes. Would you like to book one?",
      },
      { role: "user", text: "Yes, on Thursday afternoon." },
      { role: "assistant", text: "Thursday afternoon, got it. Have you been to us before?" },
    ],
  },
];

/** Calls end by themselves, so a forgotten tab does not keep a line open. */
export const MAX_CALL_SECONDS = 180;
