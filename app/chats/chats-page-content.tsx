"use client";

import { ChatLayout } from "@/components/chat/chat-layout";
import { useChatRefresh } from "@/components/chat/use-chat-refresh";
import type { ChatItem } from "@/lib/chat";

export function ChatsPageContent({ chats, viewerId }: { chats: ChatItem[]; viewerId: string }) {
  useChatRefresh();
  return <ChatLayout chats={chats} viewerId={viewerId} />;
}
