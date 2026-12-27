"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { getOrCreateDirectConversationAction } from "@/actions/messages";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import styles from "./chat.module.css";

type Person = { id: string; username: string; name: string; avatarUrl: string | null };
type Result = { query: string; users: Person[]; error?: string };

export function NewChatModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const modal = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const search = query.trim().replace(/^@/, "");
  const current = result?.query === search ? result : undefined;

  useEffect(() => {
    const dialog = modal.current;
    if (!dialog) return;
    dialog.showModal();
    return () => { dialog.close(); };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/chats/users?" + new URLSearchParams({ q: search }), { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const { users } = await response.json() as { users: Person[] };
        if (!controller.signal.aborted) setResult({ query: search, users });
      } catch {
        if (!controller.signal.aborted) setResult({ query: search, users: [], error: "People search is unavailable." });
      }
    }, 250);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [search]);

  function select(id: string) {
    setError("");
    startTransition(async () => {
      try {
        const { threadId } = await getOrCreateDirectConversationAction(id);
        if (threadId) { onClose(); router.push("/chats/" + threadId); return; }
      } catch {}
      setError("Unable to open that conversation.");
    });
  }

  return <dialog className={styles.dialog} ref={modal} aria-labelledby="new-chat-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className={styles.inboxControls}>
      <div className={styles.inboxTitle}><h2 id="new-chat-title">New chat</h2><button className={styles.icon} aria-label="Close new chat" onClick={onClose} type="button"><X aria-hidden /></button></div>
      <label className={styles.search}><Search aria-hidden /><input autoFocus aria-label="Find people" type="search" maxLength={80} value={query}
        onChange={(event) => { setQuery(event.target.value); setError(""); }} placeholder="Find people by name or @username" /></label>
    </div>
    {(error || current?.error) && <p role="alert" className={styles.error}>{error || current?.error}</p>}
    {!current && <p role="status" className={styles.empty}>Finding people…</p>}
    {current && !current.error && current.users.length === 0 && <p className={styles.empty}>No matching people to message.</p>}
    <ul className={styles.inboxList}>{current?.users.map((user) => <li key={user.id}>
      <button type="button" className={styles.personResult} onClick={() => select(user.id)} disabled={pending}>
        <ProfileAvatar name={user.name} image={user.avatarUrl} /><span className={styles.conversationText}><strong>{user.name}</strong><span>@{user.username}</span></span>
      </button>
    </li>)}</ul>
  </dialog>;
}
