"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef, useState, useTransition } from "react";
import {
  blockDirectMessageUserAction, deleteDirectMessageThreadAction, deleteMessageAction,
  sendCommunityChatMessageAction, sendDirectMessageAction, sendPlanChatMessageAction, toggleMessageLikeAction,
} from "@/actions/messages";
import { ChatLayout } from "@/components/chat/chat-layout";
import type { Message } from "@/components/chat/message-list";
import { useChatRefresh } from "@/components/chat/use-chat-refresh";
import type { ChatItem } from "@/lib/chat";
import type { ChatDetails } from "@/server/chat-queries";

export function ChatPageContent({ chats, detail, viewerId }: { chats: ChatItem[]; detail: ChatDetails; viewerId: string }) {
  const router = useRouter();
  const [reply, setReply] = useState<Message | null>(null);
  const [error, setError] = useState("");
  const [updating, startTransition] = useTransition();
  const marking = useRef(new Set<string>());
  const read = useRef<string>(null);
  useChatRefresh();

  const readThrough = useCallback(async (through: string) => {
    if (read.current === through || marking.current.has(through)) return;
    marking.current.add(through);
    try {
      const response = await fetch("/api/chats/read", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatId: detail.id, chatType: detail.type, through }),
      });
      if (response.ok) {
        read.current = through;
        window.dispatchEvent(new Event("syncup:counts-refresh"));
        router.refresh();
      }
    } catch {
      // The next visible refresh can retry.
    } finally {
      marking.current.delete(through);
    }
  }, [detail.id, detail.type, router]);

  async function send(form: FormData) {
    const kind = detail.type;
    const [field, action] = kind === "dm" ? ["threadId", sendDirectMessageAction] as const
      : kind === "community" ? ["communityId", sendCommunityChatMessageAction] as const : ["planId", sendPlanChatMessageAction] as const;
    form.set(field, detail.id);
    const result = await action(form);
    if (result.ok) {
      setReply(null);
      router.refresh();
    }
    return result;
  }

  async function interact(messageId: string, remove: boolean) {
    if (detail.type !== "dm" && detail.type !== "community") return;
    setError("");
    try {
      const changed = await (remove ? deleteMessageAction : toggleMessageLikeAction)(detail.type, detail.id, messageId);
      if (changed) {
        if (remove && reply?.id === messageId) setReply(null);
        router.refresh();
      } else setError("This message action is unavailable.");
    } catch {
      setError("This message action is unavailable.");
    }
  }

  function manageConversation(block: boolean) {
    if (!window.confirm(block ? "Block this person and hide the conversation?" : "Hide this conversation from your inbox?")) return;
    startTransition(async () => {
      try {
        const done = await (block ? blockDirectMessageUserAction : deleteDirectMessageThreadAction)(detail.id);
        if (done) {
          window.dispatchEvent(new Event("syncup:counts-refresh"));
          router.replace("/chats");
          router.refresh();
          return;
        }
      } catch {}
      setError("Could not update the conversation. Try again.");
    });
  }

  const canInteract = detail.type === "dm" || detail.type === "community";
  return <ChatLayout chats={chats} viewerId={viewerId} detail={detail} onSend={send} onReadThrough={readThrough}
    onToggleMessageLike={canInteract ? (id) => interact(id, false) : undefined}
    onDeleteMessage={canInteract ? (id) => interact(id, true) : undefined}
    onReplyToMessage={canInteract ? (message) => setReply(message) : undefined} replyTarget={reply} onCancelReply={() => setReply(null)}
    onBlockChat={detail.type === "dm" ? () => manageConversation(true) : undefined}
    onDeleteChat={detail.type === "dm" ? () => manageConversation(false) : undefined} updating={updating} error={error} />;
}
