"use client";

import Link from "next/link";
import { ArrowLeft, MessageCircle, MoreHorizontal } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import type { ChatDetails } from "@/server/chat-queries";
import type { ChatItem } from "@/lib/chat";
import { ChatSidebar } from "./chat-sidebar";
import { ChatDetailsPanel } from "./chat-details-panel";
import { ChatPlanCard } from "./chat-plan-card";
import { MessageComposer } from "./message-composer";
import { MessageList, type Message } from "./message-list";
import styles from "./chat.module.css";

export type ChatLayoutProps = {
  chats: ChatItem[];
  viewerId: string;
  detail?: ChatDetails;
  groupContext?: ReactNode;
  onSend?: (form: FormData) => Promise<{ ok: true } | { ok: false; message: string }>;
  onReadThrough?: (messageId: string) => void;
  onToggleMessageLike?: (messageId: string) => Promise<void>;
  onReplyToMessage?: (message: Message) => void;
  onDeleteMessage?: (messageId: string) => Promise<void>;
  replyTarget?: Message | null;
  onCancelReply?: () => void;
  onBlockChat?: () => void;
  onDeleteChat?: () => void;
  updating?: boolean;
  error?: string;
};

export function ChatLayout({ chats, viewerId, detail, groupContext, onSend, onReadThrough, onToggleMessageLike, onReplyToMessage, onDeleteMessage,
  replyTarget, onCancelReply, onBlockChat, onDeleteChat, updating, error }: ChatLayoutProps) {
  const details = useRef<HTMLDialogElement>(null);
  return <div className={styles.workspace} data-selected={Boolean(detail)}>
    <ChatSidebar chats={chats} selected={detail} />
    {detail ? <section className={styles.thread} aria-label="Conversation">
      <header className={styles.threadHeader}>
        <Link className={styles.back} href="/chats" aria-label="Back to inbox"><ArrowLeft aria-hidden /></Link>
        <ProfileAvatar image={detail.avatar} name={detail.title} />
        <div className={styles.headerText}>
          <h1>{detail.title}</h1>
          {detail.profileUsername && <Link href={`/profile/${encodeURIComponent(detail.profileUsername)}`}>View profile</Link>}
          {detail.communitySlug && <Link href={`/communities/${encodeURIComponent(detail.communitySlug)}`}>View community</Link>}
          {(detail.type === "plan" || detail.type === "smart") && <p>{detail.memberCount} going</p>}
          {detail.type === "community" && <span className={styles.memberAccess}>Members only</span>}
        </div>
        <button type="button" className={styles.icon} onClick={() => details.current?.showModal()} aria-label="Conversation details" aria-haspopup="dialog"><MoreHorizontal aria-hidden /></button>
      </header>
      {detail.context && <div className={styles.context}><ChatPlanCard plan={detail.context} compact /></div>}
      {groupContext}
      <div className={styles.timeline}>
        <MessageList currentUserId={viewerId} messages={detail.messages} initialScrollTargetMessageId={detail.initialScrollTargetMessageId}
          seenMessageId={detail.seenMessageId} onReadThrough={onReadThrough} onToggleMessageLike={onToggleMessageLike} onReplyToMessage={onReplyToMessage} onDeleteMessage={onDeleteMessage} />
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {detail.canChat && onSend ? <MessageComposer onSubmit={onSend} disabled={updating} allowAttachments={detail.canAttach}
        placeholder={detail.type === "dm" ? `Message ${detail.title}` : "Message the group"} replyTarget={replyTarget} onCancelReply={onCancelReply} />
        : <p className={styles.closed}>This conversation is read-only.</p>}
      <dialog ref={details} className={styles.dialog} aria-label="Conversation details"
        onClick={(event) => { if (event.target === event.currentTarget) details.current?.close(); }}>
        <ChatDetailsPanel isOpen onClose={() => details.current?.close()} onBlockChat={onBlockChat} onDeleteChat={onDeleteChat} detailsActionPending={updating}
          error={error}
          data={{
            type: detail.type, title: detail.title, description: detail.description ?? undefined, avatar: detail.avatar,
            memberCount: detail.memberCount, profileUsername: detail.profileUsername, communitySlug: detail.communitySlug, members: detail.members, canAddMembers: detail.canAddMembers,
            sharedMedia: detail.messages.flatMap((message) => message.imageUrl ? [{ id: message.id, type: "image", url: message.imageUrl, createdAt: message.createdAt }] : []),
          }} />
      </dialog>
    </section> : <section className={styles.unselected} aria-label="Conversation">
      <MessageCircle aria-hidden /><p>Select a conversation</p>
    </section>}
  </div>;
}
