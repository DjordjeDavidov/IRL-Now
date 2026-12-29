"use client";

import Link from "next/link";
import { Bell, Check, ChevronRight, Settings, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { MeetupFeedbackPanel } from "@/components/activity/meetup-feedback-panel";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import controls from "@/components/plans/plans.module.css";
import { formatDistanceToNow } from "@/lib/utils";
import type { getActivityPageData } from "@/server/queries";
import styles from "./notifications.module.css";

type Record = Awaited<ReturnType<typeof getActivityPageData>>["notifications"][number];
type Props = {
  notifications: Record[];
  businessInvitations?: ReactNode;
  feedbackPrompts: Awaited<ReturnType<typeof getActivityPageData>>["feedbackPrompts"];
  submitFeedbackAction: (form: FormData) => Promise<{ ok: boolean; message?: string }>;
};

function notificationDetails(row: Record) {
  const actor = row.users_notifications_actor_idTousers ?? row.users_notifications_related_user_idTousers;
  const name = actor?.profiles?.full_name ?? actor?.username;
  const profile = actor && `/profile/${encodeURIComponent(actor.username)}`;
  const connection = row.type === "CONNECTION_REQUESTED" || row.type === "CONNECTION_ACCEPTED";
  const href = connection ? "/profile/connections" : row.posts ? `/posts/${row.posts.id}` : row.activities ? `/activity/${row.activities.id}`
    : row.communities ? `/communities/${encodeURIComponent(row.communities.slug)}` : row.type === "FOLLOWED" ? profile : "/profile";
  const action = row.type === "FOLLOWED" ? "started following you."
    : row.type === "CONNECTION_REQUESTED" ? "sent you a connection request."
    : row.type === "CONNECTION_ACCEPTED" ? "accepted your connection request."
    : row.type === "POST_LIKED" ? "liked your post."
    : row.type === "POST_TAGGED" ? "tagged you in a post."
    : row.type === "SAVED_SEARCH_MATCH" ? "A new plan matches your saved search."
    : row.type === "POST_COMMENTED" ? "commented in a conversation."
    : row.type === "ACTIVITY_JOINED" ? "joined your plan."
    : row.type === "COMMUNITY_JOINED" ? "joined your community." : "";
  return { actor, name, action, href, summary: row.body ?? row.posts?.title ?? row.activities?.title ?? row.communities?.name };
}

export function ActivityFeed({ notifications, businessInvitations, feedbackPrompts, submitFeedbackAction }: Props) {
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [read, setRead] = useState(new Set<string>());
  const [dismissed, setDismissed] = useState(new Set<string>());
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const isUnread = (row: Record) => !row.read && !read.has(row.id);
  const rows = notifications.filter((row) => !dismissed.has(row.id));
  const shown = rows.filter((row) => !onlyUnread || isUnread(row));
  const today = new Date().toISOString().slice(0, 10);
  const dayOf = (row: Record) => new Date(row.created_at).toISOString().slice(0, 10);
  const groups = [
    { label: "Today", rows: shown.filter((row) => dayOf(row) === today) },
    { label: "Earlier", rows: shown.filter((row) => dayOf(row) !== today) },
  ];

  async function change(action: "markRead" | "markAllRead" | "dismiss", id?: string) {
    setError("");
    if (action === "markAllRead") setPending(true);
    try {
      const response = await fetch("/api/notifications", { method: "POST", keepalive: true,
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, notificationId: id }) });
      if (!response.ok) throw new Error();
      if (action === "dismiss" && id) setDismissed((items) => new Set([...items, id]));
      else setRead((items) => new Set([...items, ...(id ? [id] : rows.map((row) => row.id))]));
      window.dispatchEvent(new Event("syncup:counts-refresh"));
    } catch {
      setError("Could not update notifications. Try again.");
    } finally {
      if (action === "markAllRead") setPending(false);
    }
  }

  return <div className={styles.page}>
    <header className={styles.header}>
      <h1>Notifications</h1>
      <div className={styles.actions}>
        <button type="button" className={controls.textButton} disabled={pending || !rows.some(isUnread)} onClick={() => void change("markAllRead")}>Mark all as read</button>
        <Link className={controls.iconButton} aria-label="Settings" href="/settings"><Settings aria-hidden /></Link>
      </div>
    </header>
    <div className={styles.filters} role="group" aria-label="Notification filter">
      <button type="button" aria-pressed={!onlyUnread} onClick={() => setOnlyUnread(false)}>All</button>
      <button type="button" aria-pressed={onlyUnread} onClick={() => setOnlyUnread(true)}>Unread</button>
    </div>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {businessInvitations}
    {groups.map((group) => group.rows.length > 0 && <section key={group.label} aria-label={group.label}>
      <h2>{group.label}</h2>
      <ul className={styles.rows}>
        {group.rows.map((row) => {
          const date = new Date(row.created_at);
          const { actor, name, action, href, summary } = notificationDetails(row);
          const unseen = isUnread(row);
          const body = <>
            {name ? <ProfileAvatar name={name} image={actor?.profiles?.avatar_url} /> : <span className={styles.placeholder}><Bell aria-hidden /></span>}
            <span className={styles.copy}>
              <span><strong>{action && name ? name : row.title}</strong>{action && name ? ` ${action}` : ""}</span>
              {summary && <small>{summary}</small>}
            </span>
            <time dateTime={date.toISOString()} suppressHydrationWarning>{formatDistanceToNow(date)}</time>
            {href && <ChevronRight aria-hidden />}
          </>;
          return <li className={styles.row} data-unread={unseen} key={row.id}>
            {href ? <Link className={styles.rowContent} href={href} onClick={() => { if (unseen) void change("markRead", row.id); }}>{body}</Link> : <div className={styles.rowContent}>{body}</div>}
            {unseen && <button className={styles.rowAction} aria-label="Mark notification as read" onClick={() => void change("markRead", row.id)} type="button"><Check aria-hidden /></button>}
            <button className={styles.rowAction} aria-label="Dismiss notification" onClick={() => void change("dismiss", row.id)} type="button"><X aria-hidden /></button>
          </li>;
        })}
      </ul>
    </section>)}
    {shown.length === 0 && <p className={styles.empty}>{onlyUnread ? "No unread activity notifications." : "No activity notifications yet."}</p>}
    <MeetupFeedbackPanel prompts={feedbackPrompts} submitFeedbackAction={submitFeedbackAction} />
  </div>;
}
