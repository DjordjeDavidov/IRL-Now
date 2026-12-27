"use client";

import Link from "next/link";
import { Search } from "lucide-react";
import { useState } from "react";
import { chatHref, type ChatItem } from "@/lib/chat";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import { NewChatButton } from "./new-chat-button";
import styles from "./chat.module.css";

const filters = ["All", "Direct", "Groups"] as const;

export function ChatSidebar({ chats, selected }: { chats: ChatItem[]; selected?: Pick<ChatItem, "id" | "type"> }) {
  const [filter, setFilter] = useState<typeof filters[number]>("All");
  const [query, setQuery] = useState("");
  const search = query.trim().replace(/^@/, "").toLowerCase();
  const results = chats.filter((chat) =>
    (filter === "All" || (filter === "Direct" ? chat.type === "dm" : chat.type !== "dm")) &&
    [chat.title, chat.lastMessage, chat.metadata?.username].some((text) => text?.toLowerCase().includes(search)),
  );
  return <section className={styles.inbox} aria-label="Inbox">
    <div className={styles.inboxControls}>
      <div className={styles.inboxTitle}>
        {selected ? <h2>Inbox</h2> : <h1>Inbox</h1>}
        <NewChatButton className={styles.newChat} label="" />
      </div>
      <label className={styles.search}><Search aria-hidden /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
        aria-label="Search conversations" placeholder="Search conversations" /></label>
      <div className={styles.filters} role="group" aria-label="Conversation type">
        {filters.map((value) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{value}</button>)}
      </div>
    </div>
    <ul className={styles.inboxList}>
      {results.map((chat) => {
        const current = chat.id === selected?.id && chat.type === selected.type;
        const date = chat.lastMessageAt ? new Date(chat.lastMessageAt) : null;
        return <li key={`${chat.type}:${chat.id}`}>
          <Link className={styles.conversation} href={chatHref(chat.type, chat.id)} aria-current={current ? "page" : undefined} prefetch={false}>
            <ProfileAvatar image={chat.avatar} name={chat.title} />
            <span className={styles.conversationText}><strong>{chat.title}</strong><span>{chat.lastMessage || "No messages yet"}</span></span>
            <span className={styles.conversationMeta}>
              {date && <time dateTime={date.toISOString()}>{new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(date)}</time>}
              {chat.unreadCount > 0 && <span className={styles.badge} aria-label={`${chat.unreadCount} unread messages`}>{chat.unreadCount > 99 ? "99+" : chat.unreadCount}</span>}
            </span>
          </Link>
        </li>;
      })}
    </ul>
    {!results.length && <p className={styles.empty}>{chats.length ? "No conversations match this view." : "No conversations yet. Start a direct chat or join a community."}</p>}
  </section>;
}
