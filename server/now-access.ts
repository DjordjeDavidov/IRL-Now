import "server-only";

import type { Prisma } from "@prisma/client";
import { chatIdPattern } from "@/lib/chat";
import { prisma } from "@/lib/prisma";
import { availableUserWhere } from "@/server/content-access";
import { hasNowMode } from "@/server/now-interests";
import { personalAccount, type NowTx } from "@/server/now-match";

export function nowGroupAudience(viewer: string): Prisma.now_groupsWhereInput {
  return { members: { none: { state: "ACCEPTED", user: { is: { OR: [
    { blocks_blocks_blocked_idTousers: { some: { blocker_id: viewer } } },
    { blocks_blocks_blocker_idTousers: { some: { blocked_id: viewer } } },
  ] } } } } };
}

export function nowChatWhere(viewer: string): Prisma.now_groupsWhereInput {
  return { chat_opened_at: { not: null }, AND: [nowGroupAudience(viewer), {
    members: { some: { user_id: viewer, state: "ACCEPTED", user: { is: personalAccount } } },
  }] };
}

export async function nowInbox(user: string) {
  if (!await hasNowMode()) return [];
  const groups = await prisma.now_groups.findMany({ where: nowChatWhere(user), orderBy: { created_at: "desc" }, take: 50,
    select: { id: true, interest: { select: { name: true } },
      members: { where: { user_id: user }, select: { last_read_at: true, accepted_at: true } },
      messages: { where: { sender: { is: availableUserWhere(user) } }, orderBy: [{ created_at: "desc" }, { id: "desc" }], take: 1, select: { body: true, created_at: true } },
    },
  });
  const groupIds = groups.map((group) => group.id);
  if (!groupIds.length) return [];
  const counts = await prisma.$queryRaw<{ id: string; unread: number }[]>`
    SELECT member.group_id AS id, count(*)::int AS unread
    FROM public.now_group_members member JOIN public.now_group_messages message ON message.group_id = member.group_id
    JOIN public.users u ON u.id = message.sender_id
    WHERE member.group_id = ANY(${groupIds}::uuid[]) AND member.user_id = ${user}::uuid AND member.state = 'ACCEPTED'
      AND message.sender_id <> member.user_id AND u.status = 'ACTIVE'
      AND message.created_at > coalesce(member.last_read_at, member.accepted_at)
      AND NOT EXISTS (SELECT 1 FROM public.blocks b WHERE (b.blocker_id = ${user}::uuid AND b.blocked_id = u.id) OR (b.blocked_id = ${user}::uuid AND b.blocker_id = u.id))
    GROUP BY member.group_id
  `;
  const unread = new Map(counts.map((row) => [row.id, row.unread]));
  return groups.map((group) => ({ id: group.id, type: "smart" as const, title: group.interest.name, avatar: null,
    lastMessage: group.messages[0]?.body ?? "Smart Invite group", lastMessageAt: group.messages[0]?.created_at ?? null, unreadCount: unread.get(group.id) ?? 0 }));
}

export async function nowChatDetail(viewer: string, id: string) {
  if (!chatIdPattern.test(id) || !await hasNowMode()) return null;
  const group = await prisma.now_groups.findFirst({ where: { id, AND: [nowChatWhere(viewer)] }, select: {
    id: true, mode: true, status: true, ends_at: true, starts_at: true, capacity: true, city: true, area: true, decision: true,
    interest: { select: { name: true } },
    members: { where: { state: "ACCEPTED", user: { is: personalAccount } }, select: { user_id: true, catch_up: true,
      user: { select: { username: true, profiles: { select: { full_name: true } } } } } },
    messages: { where: { sender: { is: availableUserWhere(viewer) } }, orderBy: [{ created_at: "desc" }, { id: "desc" }], take: 160,
      select: { id: true, body: true, sender_id: true, created_at: true, sender: { select: { username: true, profiles: { select: { full_name: true, avatar_url: true } } } } } },
  } });
  if (!group) return null;
  const { messages, members, ...detail } = group;
  const snapshot = members.find(({ user_id }) => user_id === viewer)?.catch_up;
  const catchUp = snapshot && typeof snapshot === "object" && !Array.isArray(snapshot) &&
    typeof snapshot.accepted === "number" && typeof snapshot.remaining === "number"
    ? { accepted: snapshot.accepted, remaining: snapshot.remaining, decision: typeof snapshot.decision === "string" ? snapshot.decision : null }
    : null;
  return { ...detail, participants: members.map(({ user }) => user.profiles?.full_name ?? user.username),
    catchUp,
    messages: messages.reverse().map((message) => ({ id: message.id, text: message.body, senderId: message.sender_id,
      senderName: message.sender.profiles?.full_name ?? message.sender.username, senderAvatar: message.sender.profiles?.avatar_url ?? null, createdAt: message.created_at })),
  };
}

export async function markNowRead(tx: NowTx, viewer: string, id: string, through: string) {
  if (!await hasNowMode() || !await tx.now_group_messages.count({ where: { id: through, group_id: id, sender: { is: availableUserWhere(viewer) }, group: { is: nowChatWhere(viewer) } } })) return false;
  await tx.$executeRaw`
    UPDATE public.now_group_members member SET last_read_at = GREATEST(member.last_read_at, message.created_at)
    FROM public.now_group_messages message
    WHERE member.group_id = ${id}::uuid AND member.user_id = ${viewer}::uuid AND member.state = 'ACCEPTED'
      AND message.id = ${through}::uuid AND message.group_id = member.group_id
  `;
  return true;
}
