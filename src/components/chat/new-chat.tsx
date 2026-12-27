"use client";

import { useApp } from "@/components/app/app-context";
import type { AssistantId } from "@/lib/assistants";
import { ChatView } from "./chat-view";

/** Remounts on every "New chat": the address may already say /chat while a finished chat is on screen. */
export function NewChat({ assistant }: { assistant: AssistantId }) {
  const { draftKey } = useApp();
  return <ChatView key={draftKey} initial={null} initialAssistant={assistant} />;
}
