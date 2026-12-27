import { notFound } from "next/navigation";
import { ChatShell } from "@/components/chat/chat-shell";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { getPlanChatDetails, getUnifiedChatsData } from "@/server/chat-queries";
import { ChatPageContent } from "../../[chatId]/chat-page-content";

export default async function PlanChatPage({ params }: { params: Promise<{ planId: string }> }) {
  const [{ planId }, viewer] = await Promise.all([params, getCurrentUserOrRedirect()]);
  const detail = await getPlanChatDetails(viewer.id, planId);
  if (!detail) notFound();
  const chats = await getUnifiedChatsData(viewer.id);
  return <ChatShell viewerId={viewer.id}><ChatPageContent key={detail.id} chats={chats} detail={detail} viewerId={viewer.id} /></ChatShell>;
}
