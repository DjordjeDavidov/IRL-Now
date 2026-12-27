import { ChatShell } from "@/components/chat/chat-shell";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { getUnifiedChatsData } from "@/server/chat-queries";
import { ChatsPageContent } from "./chats-page-content";

export default async function ChatsPage() {
  const viewer = await getCurrentUserOrRedirect();
  const chats = await getUnifiedChatsData(viewer.id);
  return <ChatShell viewerId={viewer.id}><ChatsPageContent chats={chats} viewerId={viewer.id} /></ChatShell>;
}
