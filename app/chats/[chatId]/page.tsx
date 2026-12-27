import { notFound } from "next/navigation";
import { ChatShell } from "@/components/chat/chat-shell";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { getUnifiedChatsData, getUnifiedChatDetails } from "@/server/chat-queries";
import { ChatPageContent } from "./chat-page-content";

export default async function ChatPage({ params }: { params: Promise<{ chatId: string }> }) {
  const [{ chatId }, viewer] = await Promise.all([params, getCurrentUserOrRedirect()]);
  const detail = await getUnifiedChatDetails(viewer.id, chatId);
  if (!detail) notFound();
  const chats = await getUnifiedChatsData(viewer.id);
  return <ChatShell viewerId={viewer.id}><ChatPageContent key={detail.id} chats={chats} detail={detail} viewerId={viewer.id} /></ChatShell>;
}
