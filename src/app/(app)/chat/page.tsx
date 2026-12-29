import { NewChat } from "@/components/chat/new-chat";
import { ASSISTANT_IDS, type AssistantId } from "@/lib/assistants";
import { exampleInstructions, findExample } from "@/lib/examples";

export const metadata = { title: "New chat" };

export default async function NewChatPage({
  searchParams,
}: {
  searchParams: Promise<{ assistant?: string; example?: string }>;
}) {
  const { assistant, example: slug } = await searchParams;
  const known = ASSISTANT_IDS.find((id) => id === assistant) as AssistantId | undefined;
  // From "Use it in Parley" on the public site.
  const example = findExample(slug);
  return (
    <NewChat
      key={known ?? example?.slug}
      assistant={known ?? "general"}
      template={
        example && { name: example.name, starters: example.starters, instructions: exampleInstructions(example) }
      }
    />
  );
}
