"use client";

import { useState } from "react";
import { useApp } from "@/components/app/app-context";
import type { AssistantId } from "@/lib/assistants";
import { ChatView, type ChatTemplate } from "./chat-view";

/** Remounts on every "New chat": the address may already say /chat while a finished chat is on screen. */
export function NewChat({ assistant, template }: { assistant: AssistantId; template?: ChatTemplate }) {
  const { draftKey } = useApp();
  // "New chat" means an empty one, so the template only applies to the first.
  const [firstKey] = useState(draftKey);
  return (
    <ChatView
      key={draftKey}
      initial={null}
      initialAssistant={assistant}
      template={draftKey === firstKey ? template : undefined}
    />
  );
}
