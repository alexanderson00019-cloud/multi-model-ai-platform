import { notFound } from "next/navigation";
import { cache } from "react";
import { ChatView } from "@/components/chat/chat-view";
import { AppError } from "@/lib/errors";
import { getConversation } from "@/server/conversations";
import { requirePageUser } from "@/server/session";

type Props = { params: Promise<{ id: string }> };

const load = cache(async (id: string) => {
  const user = await requirePageUser();
  try {
    return await getConversation(user.id, id);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) notFound();
    throw error;
  }
});

export async function generateMetadata({ params }: Props) {
  return { title: (await load((await params).id)).title };
}

export default async function ChatPage({ params }: Props) {
  const { id } = await params;
  return <ChatView key={id} initial={await load(id)} />;
}
