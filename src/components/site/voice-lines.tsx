"use client";

import type { VoiceConversation } from "@elevenlabs/client";
import { Mic, MicOff, Phone, PhoneOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { ExampleTurn } from "@/lib/examples";
import { MAX_CALL_SECONDS, VOICE_AGENTS, type VoiceAgent, type VoiceAgentId } from "@/lib/voice-agents";
import { Transcript } from "./transcript";

type Phase = "idle" | "connecting" | "live";

/** The browser's reason, in words a visitor can act on. */
function explain(cause: unknown): string {
  const name = cause instanceof DOMException ? cause.name : "";
  if (name === "NotAllowedError") return "Your browser blocked the microphone. Allow it for this site and call again.";
  if (name === "NotFoundError") return "No microphone was found. Connect one and call again.";
  return "The call could not be connected. The line may be busy, so try again in a minute.";
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** `lines` holds the ElevenLabs address of every agent that is switched on. */
export function VoiceLines({ lines }: { lines: Partial<Record<VoiceAgentId, string>> }) {
  const [active, setActive] = useState<VoiceAgentId | null>(null);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {VOICE_AGENTS.map((agent) => (
        <Line
          key={agent.id}
          agent={agent}
          address={lines[agent.id]}
          blocked={active !== null && active !== agent.id}
          onActive={(on) => setActive(on ? agent.id : null)}
        />
      ))}
    </div>
  );
}

interface LineProps {
  agent: VoiceAgent;
  address?: string;
  /** Another call is running. */
  blocked: boolean;
  onActive: (active: boolean) => void;
}

function Line({ agent, address, blocked, onActive }: LineProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [turns, setTurns] = useState<ExampleTurn[]>([]);
  const [error, setError] = useState<string | null>(null);
  const call = useRef<VoiceConversation | null>(null);
  /** Goes up whenever a call starts or ends, so late events of an old call are ignored. */
  const attempt = useRef(0);

  useEffect(
    () => () => {
      attempt.current++;
      void call.current?.endSession();
    },
    [],
  );

  useEffect(() => {
    if (phase !== "live") return;
    const timer = setInterval(() => setSeconds((value) => value + 1), 1_000);
    return () => clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (seconds >= MAX_CALL_SECONDS) void call.current?.endSession();
  }, [seconds]);

  function finish(message: string | null) {
    attempt.current++;
    call.current = null;
    setPhase("idle");
    setSpeaking(false);
    setError(message);
    onActive(false);
  }

  async function start() {
    if (!address) return;
    const mine = ++attempt.current;
    const current = () => attempt.current === mine;
    setPhase("connecting");
    setTurns([]);
    setSeconds(0);
    setMuted(false);
    setError(null);
    onActive(true);
    try {
      const { Conversation } = await import("@elevenlabs/client");
      const conversation = await Conversation.startSession({
        agentId: address,
        connectionType: "websocket",
        textOnly: false,
        onMessage: ({ role, message }) => {
          if (current()) setTurns((list) => [...list, { role: role === "user" ? "user" : "assistant", text: message }]);
        },
        onModeChange: ({ mode }) => current() && setSpeaking(mode === "speaking"),
        onDisconnect: (details) => {
          if (current()) finish(details.reason === "error" ? "The call was cut off. You can call again." : null);
        },
      });
      if (!current()) return void conversation.endSession();
      call.current = conversation;
      setPhase("live");
    } catch (cause) {
      if (current()) finish(explain(cause));
    }
  }

  function hangUp() {
    const running = call.current;
    finish(null);
    void running?.endSession();
  }

  function toggleMute() {
    call.current?.setMicMuted(!muted);
    setMuted(!muted);
  }

  const calling = phase !== "idle";
  const state =
    phase === "connecting" ? "Connecting" : speaking ? "Speaking" : muted ? "Your microphone is off" : "Listening";

  return (
    <article aria-labelledby={`line-${agent.id}`} className="flex flex-col rounded-2xl border border-line p-5 sm:p-7">
      <h3 id={`line-${agent.id}`} className="text-xl font-bold">
        {agent.name}
      </h3>
      <p className="text-sm text-muted">{agent.job}</p>
      <p className="mt-3">{agent.summary}</p>

      {address && (
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {calling ? (
            <>
              <Button variant="danger" onClick={hangUp}>
                <PhoneOff /> End call
              </Button>
              <Button onClick={toggleMute} disabled={phase !== "live"} aria-pressed={muted}>
                {muted ? <MicOff /> : <Mic />} {muted ? "Unmute" : "Mute"}
              </Button>
              <p className="ml-1 text-sm">
                <span role="status" className="font-semibold">
                  {state}
                </span>
                {phase === "live" && <span className="ml-2 tabular-nums text-muted">{clock(seconds)}</span>}
              </p>
            </>
          ) : (
            <Button variant="primary" onClick={() => void start()} disabled={blocked}>
              <Phone /> Call {agent.name}
            </Button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-danger-tint px-3 py-2.5 text-sm text-danger">
          {error}
        </p>
      )}

      {address && !calling && (
        <div className="mt-5 text-sm">
          <p className="font-semibold">Try saying</p>
          <ul className="mt-1 space-y-0.5 text-muted">
            {agent.tryAsking.map((line) => (
              <li key={line}>“{line}”</li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-6 border-t border-line pt-5">
        {turns.length > 0 || calling ? (
          <>
            <h4 className="mb-4 text-sm font-semibold text-muted">Your call</h4>
            <div aria-live="polite">
              <Transcript turns={turns} speaker={agent.name} label={`Your call with ${agent.name}`} />
            </div>
            {!turns.length && <p className="text-sm text-muted">What is said appears here.</p>}
          </>
        ) : (
          <>
            <h4 className="mb-4 text-sm font-semibold text-muted">Sample call</h4>
            <Transcript turns={agent.sample} speaker={agent.name} label={`Sample call with ${agent.name}`} />
          </>
        )}
      </div>
    </article>
  );
}
