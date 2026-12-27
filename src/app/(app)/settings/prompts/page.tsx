import { PromptLibrary } from "@/components/settings/prompt-library";
import { db } from "@/server/db";
import { requirePageUser } from "@/server/session";

export const metadata = { title: "Prompts" };

export default async function PromptsPage() {
  const user = await requirePageUser();
  const prompts = await db.savedPrompt.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, content: true },
  });
  return <PromptLibrary prompts={prompts} />;
}
