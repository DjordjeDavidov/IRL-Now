"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef } from "react";
import { respondToNowGroup, sendNowGroupMessage } from "@/actions/now-mode";
import { ChatLayout } from "@/components/chat/chat-layout";
import { useChatRefresh } from "@/components/chat/use-chat-refresh";
import type { ChatItem } from "@/lib/chat";
import type { nowChatDetail } from "@/server/now-access";
import { NowControls } from "./now-controls";
import styles from "./now.module.css";

type Group = NonNullable<Awaited<ReturnType<typeof nowChatDetail>>>;
const dateTime = new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Belgrade" });

export function SmartChat({ group, chats, viewer, open, where }: { group: Group; chats: ChatItem[]; viewer: string; open: boolean; where: string }) {
  const router = useRouter();
  const read = useRef("");
  const marking = useRef(new Set<string>());
  useChatRefresh();
  const readThrough = useCallback(async (through: string) => {
    if (read.current === through || marking.current.has(through)) return;
    marking.current.add(through);
    try {
      const response = await fetch("/api/chats/read", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatId: group.id, chatType: "smart", through }) });
      if (response.ok) {
        read.current = through;
        window.dispatchEvent(new Event("syncup:counts-refresh"));
        router.refresh();
      }
    } catch { /* Retried when the conversation is refreshed. */ }
    finally { marking.current.delete(through); }
  }, [group.id, router]);
  const catchUp = group.catchUp;
  const count = group.participants.length;
  const groupContext = <div className={styles.context}>
    <p className={styles.notice}><strong>{dateTime.format(group.starts_at)} · {where}</strong> · {count} going
      {group.status === "RECRUITING" ? ` · ${group.capacity - count} open` : ""}</p>
    <details>
      <summary>Group plan and controls</summary>
      <div>
        <p className={styles.muted}>{group.participants.join(", ")}</p>
        {group.decision && <p className={styles.notice}><strong>Pinned decision</strong> {group.decision}</p>}
        {open && <NowControls action={respondToNowGroup} group={group.id} controls={[{ operation: "pin", label: "Save pinned decision" }]}>
          <label>Group decision<input name="decision" maxLength={500} defaultValue={group.decision ?? ""} /></label>
        </NowControls>}
        <NowControls action={respondToNowGroup} group={group.id} controls={[
          ...(open && count >= 2 && group.status === "RECRUITING" ? [
            { operation: "close", label: "Close recruitment", confirm: "Close recruitment and keep the current group?" },
          ] : []),
          ...(open && count >= 2 && (group.status === "RECRUITING" || group.status === "CLOSED") ? [
            { operation: "start", label: "Start with current members", confirm: "Start with current members? Open invitations will expire." },
          ] : []),
          ...(open ? [{ operation: "end", label: "End activity", confirm: "End this activity for the group and make chat read-only?" },
            { operation: "cancel", label: "Cancel activity", confirm: "Cancel this activity for the group?" }] : []),
          { operation: "leave", label: "Leave group", confirm: "Leave this group? Its chat will no longer be available to you." },
        ]} />
      </div>
    </details>
    {catchUp && <p className={styles.muted}>
      <strong>Group catch-up</strong> · When you joined, {catchUp.accepted} accepted and {catchUp.remaining} seats were open.
      {typeof catchUp.decision === "string" ? ` Pinned then: ${catchUp.decision}` : " The group hadn't pinned a decision yet."}
    </p>}
  </div>;
  return <ChatLayout chats={chats} viewerId={viewer} groupContext={groupContext}
    detail={{ type: "smart", id: group.id, title: group.interest.name, avatar: null, canChat: open,
      memberCount: count, messages: group.messages, description: "Private Smart Invite group" }}
    onReadThrough={readThrough} onSend={async (form) => {
      form.set("smartId", group.id);
      const result = await sendNowGroupMessage(form);
      if (result.ok) router.refresh();
      return result;
    }} />;
}
