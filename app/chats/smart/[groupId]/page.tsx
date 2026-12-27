import { notFound } from "next/navigation";
import { ChatShell } from "@/components/chat/chat-shell";
import { SmartChat } from "@/components/now/smart-chat";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { getUnifiedChatsData } from "@/server/chat-queries";
import { nowChatDetail } from "@/server/now-access";
import { nowLocation } from "@/server/now-view";

export default async function SmartChatPage({ params }: { params: Promise<{ groupId: string }> }) {
  const [viewer, { groupId }] = await Promise.all([getCurrentUserOrRedirect(), params]);
  const group = await nowChatDetail(viewer.id, groupId);
  if (!group) notFound();
  const chats = await getUnifiedChatsData(viewer.id);
  const open = group.ends_at > new Date() && group.status !== "ENDED" && group.status !== "CANCELLED";
  return <ChatShell viewerId={viewer.id}><SmartChat key={group.id} group={group} chats={chats}
    viewer={viewer.id} open={open} where={group.mode === "ONLINE" ? "Online" : nowLocation(group.city, group.area)} /></ChatShell>;
}
