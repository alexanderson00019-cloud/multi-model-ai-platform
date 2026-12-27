import { NewChat } from "@/components/chat/new-chat";
import { ASSISTANT_IDS, type AssistantId } from "@/lib/assistants";

export const metadata = { title: "New chat" };

export default async function NewChatPage({ searchParams }: { searchParams: Promise<{ assistant?: string }> }) {
  const { assistant } = await searchParams;
  const known = ASSISTANT_IDS.find((id) => id === assistant) as AssistantId | undefined;
  return <NewChat key={known} assistant={known ?? "general"} />;
}
