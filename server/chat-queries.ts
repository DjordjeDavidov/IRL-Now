import "server-only";

import { Prisma } from "@prisma/client";
import { chatIdPattern, sharedPlanId, type ChatItem, type ChatKind } from "@/lib/chat";
import { prisma } from "@/lib/prisma";
import { communityChatWhere, directChatWhere, hasPlanChat, planChatOpen, planChatWhere } from "@/server/chat-access";
import { hasChatMediaConfiguration } from "@/server/chat-media";
import { availableUserWhere, upcomingActivityWhere, visibleActivityWhere, visibleProfileWhere } from "@/server/content-access";

const person = { id: true, username: true, profiles: { select: { full_name: true, avatar_url: true } } } as const;
const planPreview = { id: true, title: true, image_url: true, start_time: true, location_text: true, city: true } as const;
const messageFields = { id: true, sender_id: true, message: true, created_at: true, is_deleted: true, reply_to_message_id: true, users: { select: person } } as const;
const newest = [{ created_at: "desc" }, { id: "desc" }] as const;
const oldest = [{ created_at: "asc" }, { id: "asc" }] as const;
const epoch = new Date(0);

type Person = Prisma.usersGetPayload<{ select: typeof person }>;
type Plan = Prisma.activitiesGetPayload<{ select: typeof planPreview }>;
type Row = { id: string; sender_id: string; message: string; created_at: Date; is_deleted?: boolean; reply_to_message_id?: string | null; image_url?: string | null; users: Person };
type Like = { message_id: string; user_id: string };
export type ChatPlanPreview = { id: string; title: string; image: string | null; start: Date; location: string | null };

const nameOf = (user: Person) => user.profiles?.full_name || user.username;
const avatarOf = (user: Person) => user.profiles?.avatar_url ?? null;
const previewOf = (plan: Plan): ChatPlanPreview => ({ id: plan.id, title: plan.title, image: plan.image_url, start: plan.start_time, location: [plan.location_text, plan.city].filter(Boolean).join(" · ") || null });
const inboxText = (message?: { message: string; is_deleted?: boolean; image_url?: string | null }) =>
  message?.is_deleted ? "Deleted message" : message?.image_url && !message.message ? "Sent an image" : message && sharedPlanId(message.message) ? "Shared a plan" : message?.message || null;

async function inboxUnread(viewer: string, kind: ChatKind, ids: string[]) {
  if (!ids.length) return new Map<string, number>();
  const selected = Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`));
  const senderVisible = Prisma.sql`u.status = 'ACTIVE' AND u.id <> ${viewer}::uuid AND NOT EXISTS (
    SELECT 1 FROM public.blocks b WHERE (b.blocker_id = u.id AND b.blocked_id = ${viewer}::uuid)
      OR (b.blocked_id = u.id AND b.blocker_id = ${viewer}::uuid)
  )`;
  // Compare cursors in PostgreSQL so sub-millisecond message timestamps stay exact.
  const query = kind === "dm" ? Prisma.sql`
    SELECT p.thread_id AS id, count(*)::int AS unread
    FROM public.direct_message_thread_participants p JOIN public.direct_messages m ON m.thread_id = p.thread_id
    JOIN public.users u ON u.id = m.sender_id
    WHERE p.user_id = ${viewer}::uuid AND p.hidden_at IS NULL AND p.thread_id IN (${selected})
      AND m.created_at > p.last_read_at AND NOT m.is_deleted AND ${senderVisible}
    GROUP BY p.thread_id` : kind === "community" ? Prisma.sql`
    SELECT p.community_id AS id, count(*)::int AS unread
    FROM public.community_members p JOIN public.community_chats c ON c.community_id = p.community_id
    JOIN public.community_chat_messages m ON m.community_chat_id = c.id JOIN public.users u ON u.id = m.sender_id
    WHERE p.user_id = ${viewer}::uuid AND p.community_id IN (${selected})
      AND m.created_at > p.last_read_at AND NOT m.is_deleted AND ${senderVisible}
    GROUP BY p.community_id` : Prisma.sql`
    SELECT a.id, count(*)::int AS unread
    FROM public.activities a JOIN public.plan_chat_messages m ON m.activity_id = a.id JOIN public.users u ON u.id = m.sender_id
    LEFT JOIN public.plan_chat_reads r ON r.activity_id = a.id AND r.user_id = ${viewer}::uuid
    LEFT JOIN public.activity_participants p ON p.activity_id = a.id AND p.user_id = ${viewer}::uuid
    WHERE a.id IN (${selected}) AND (p.user_id IS NOT NULL OR a.creator_id = ${viewer}::uuid)
      AND m.created_at > GREATEST(COALESCE(r.last_read_at, a.created_at), COALESCE(p.joined_at, a.created_at)) AND ${senderVisible}
    GROUP BY a.id`;
  const counts = await prisma.$queryRaw<{ id: string; unread: number }[]>(query);
  return new Map(counts.map(({ id, unread }) => [id, unread]));
}

async function groupInbox(viewer: string) {
  const sender = { is: availableUserWhere(viewer) };
  const groups = await prisma.communities.findMany({
    where: communityChatWhere(viewer), orderBy: { updated_at: "desc" }, take: 50,
    select: { id: true, name: true, icon_url: true, cover_url: true,
      community_chat: { select: { messages: { where: { users: sender }, orderBy: [...newest], take: 1, select: { message: true, created_at: true, is_deleted: true } } } },
    },
  });
  const unread = await inboxUnread(viewer, "community", groups.map(({ id }) => id));
  return groups.map((group): ChatItem => {
    const last = group.community_chat?.messages[0];
    return { id: group.id, type: "community", title: group.name, avatar: group.icon_url ?? group.cover_url, lastMessage: inboxText(last), lastMessageAt: last?.created_at ?? null, unreadCount: unread.get(group.id) ?? 0 };
  });
}

async function directInbox(viewer: string) {
  const threads = await prisma.direct_message_threads.findMany({
    where: directChatWhere(viewer), orderBy: { updated_at: "desc" }, take: 50,
    select: { id: true, participants: { select: { user_id: true, users: { select: person } } },
      messages: { orderBy: [...newest], take: 1, select: { created_at: true, message: true, is_deleted: true, image_url: true } },
    },
  });
  const unread = await inboxUnread(viewer, "dm", threads.map(({ id }) => id));
  return threads.flatMap((thread): ChatItem[] => {
    const peer = thread.participants.find((row) => row.user_id !== viewer)?.users;
    if (!peer || thread.participants.length !== 2) return [];
    const last = thread.messages[0];
    return [{ id: thread.id, type: "dm", title: nameOf(peer), avatar: avatarOf(peer), lastMessage: inboxText(last), lastMessageAt: last?.created_at ?? null, unreadCount: unread.get(thread.id) ?? 0, metadata: { username: peer.username } }];
  });
}

async function planInbox(viewer: string) {
  if (!await hasPlanChat()) return [];
  const sender = { is: availableUserWhere(viewer) };
  const plans = await prisma.activities.findMany({
    where: { AND: [planChatWhere(viewer), { OR: [{ start_time: { gt: new Date() }, status: { in: ["OPEN", "FULL"] } }, { plan_chat_messages: { some: { sender } } }] }] },
    orderBy: { start_time: "desc" }, take: 50,
    select: { id: true, title: true, image_url: true,
      plan_chat_messages: { where: { sender }, orderBy: [...newest], take: 1, select: { message: true, created_at: true } },
    },
  });
  const unread = await inboxUnread(viewer, "plan", plans.map(({ id }) => id));
  return plans.map((plan): ChatItem => {
    const last = plan.plan_chat_messages[0];
    return { id: plan.id, type: "plan", title: plan.title, avatar: plan.image_url, lastMessage: inboxText(last), lastMessageAt: last?.created_at ?? null, unreadCount: unread.get(plan.id) ?? 0 };
  });
}

export async function getUnifiedChatsData(viewer: string) {
  const { nowInbox } = await import("@/server/now-access");
  const lists = await Promise.all([directInbox(viewer), groupInbox(viewer), planInbox(viewer), nowInbox(viewer)]);
  return lists.flat().sort((a, b) => (b.lastMessageAt?.getTime() ?? 0) - (a.lastMessageAt?.getTime() ?? 0) || a.title.localeCompare(b.title));
}

async function projectMessages(viewer: string, rows: Row[], likes: Like[] = []) {
  const plans = Array.from(new Set(rows.flatMap((row) => {
    const id = !row.is_deleted && sharedPlanId(row.message);
    return id ? [id] : [];
  })));
  const visible = plans.length ? await prisma.activities.findMany({ where: { id: { in: plans }, AND: [visibleActivityWhere(viewer)] }, select: planPreview }) : [];
  const byPlan = new Map(visible.map((plan) => [plan.id, previewOf(plan)]));
  const byMessage = new Map(rows.map((row) => [row.id, row]));
  const likeCounts = new Map<string, number>();
  const liked = new Set<string>();
  for (const like of likes) {
    likeCounts.set(like.message_id, (likeCounts.get(like.message_id) ?? 0) + 1);
    if (like.user_id === viewer) liked.add(like.message_id);
  }
  return rows.map((row) => {
    const reply = byMessage.get(row.reply_to_message_id ?? "");
    const planId = sharedPlanId(row.message);
    return {
      id: row.id, senderId: row.sender_id, senderName: nameOf(row.users), senderAvatar: avatarOf(row.users), createdAt: row.created_at,
      text: row.is_deleted ? "" : planId ? "Shared a plan" : row.message,
      imageUrl: row.is_deleted ? null : row.image_url, isDeleted: row.is_deleted,
      plan: !row.is_deleted && planId ? byPlan.get(planId) ?? null : undefined,
      likeCount: likeCounts.get(row.id) ?? 0, likedByCurrentUser: liked.has(row.id),
      replyTo: reply ? { id: reply.id, senderId: reply.sender_id, senderName: nameOf(reply.users), text: inboxText(reply) ?? "Message", isDeleted: reply.is_deleted } : null,
    };
  });
}

export type ChatDetails = {
  type: ChatKind; id: string; title: string; avatar: string | null; canChat: boolean; canAttach?: boolean;
  description?: string | null; profileUsername?: string; communitySlug?: string; memberCount?: number;
  context?: ChatPlanPreview; initialScrollTargetMessageId?: string; seenMessageId?: string;
  members?: { id: string; username: string; name: string; avatar: string | null; role: "OWNER" | "ADMIN" | "MODERATOR" | "MEMBER"; isCurrentUser: boolean }[];
  canAddMembers?: boolean;
  messages: import("@/components/chat/message-list").Message[];
};

const firstUnread = (viewer: string, rows: Row[], at: Date) => rows.find((row) => row.sender_id !== viewer && !row.is_deleted && row.created_at > at)?.id;

export async function getPlanChatDetails(viewer: string, id: string): Promise<ChatDetails | null> {
  if (!chatIdPattern.test(id) || !await hasPlanChat()) return null;
  const plan = await prisma.activities.findFirst({ where: { id, AND: [planChatWhere(viewer)] }, select: {
    ...planPreview, status: true, description: true, created_at: true, _count: { select: { activity_participants: true } },
    activity_participants: { where: { user_id: viewer }, select: { joined_at: true } }, plan_chat_reads: { where: { user_id: viewer }, select: { last_read_at: true } },
    plan_chat_messages: { where: { sender: { is: availableUserWhere(viewer) } }, orderBy: [...oldest], select: { id: true, message: true, sender_id: true, created_at: true, sender: { select: person } } },
  } });
  if (!plan) return null;
  const rows = plan.plan_chat_messages.map(({ sender, ...row }) => ({ ...row, users: sender }));
  return { type: "plan", id, title: plan.title, avatar: plan.image_url, description: plan.description, context: previewOf(plan),
    canChat: planChatOpen(plan.status), memberCount: plan._count.activity_participants,
    messages: await projectMessages(viewer, rows), initialScrollTargetMessageId: firstUnread(viewer, rows, plan.plan_chat_reads[0]?.last_read_at ?? plan.activity_participants[0]?.joined_at ?? plan.created_at) };
}

export async function getUnifiedChatDetails(viewer: string, id: string): Promise<ChatDetails | null> {
  if (!chatIdPattern.test(id)) return null;
  const thread = await prisma.direct_message_threads.findFirst({ where: { id, AND: [directChatWhere(viewer)] }, select: {
    participants: { select: { user_id: true, last_read_at: true, joined_at: true, users: { select: person } } },
    messages: { where: { users: { is: availableUserWhere(viewer) } }, orderBy: [...oldest], select: { ...messageFields, image_url: true } },
  } });
  if (thread) {
    const peer = thread.participants.find((row) => row.user_id !== viewer);
    const member = thread.participants.find((row) => row.user_id === viewer);
    if (!peer || !member || thread.participants.length !== 2) return null;
    const [profile, likes] = await Promise.all([
      prisma.users.findFirst({ where: { id: peer.user_id, AND: [visibleProfileWhere(viewer)] }, select: { username: true } }),
      thread.messages.length ? prisma.direct_message_likes.findMany({ where: { message_id: { in: thread.messages.map((row) => row.id) } }, select: { message_id: true, user_id: true } }) : [],
    ]);
    const seen = thread.messages.findLast((row) => row.sender_id === viewer && !row.is_deleted && row.created_at <= peer.last_read_at);
    return { type: "dm", id, title: nameOf(peer.users), avatar: avatarOf(peer.users), canChat: true, canAttach: hasChatMediaConfiguration(), profileUsername: profile?.username,
      initialScrollTargetMessageId: firstUnread(viewer, thread.messages, member.last_read_at ?? member.joined_at), seenMessageId: seen?.id,
      messages: await projectMessages(viewer, thread.messages, likes) };
  }

  const group = await prisma.communities.findFirst({ where: { id, AND: [communityChatWhere(viewer)] }, select: {
    name: true, slug: true, description: true, icon_url: true, cover_url: true, _count: { select: { community_members: true } },
    community_members: { where: { users: { is: availableUserWhere(viewer) } }, orderBy: { joined_at: "asc" },
      select: { user_id: true, role: true, last_read_at: true, joined_at: true, users: { select: person } } },
    community_chat: { select: { messages: { where: { users: { is: availableUserWhere(viewer) } }, orderBy: [...oldest], select: messageFields } } },
  } });
  if (!group) return null;
  const rows = group.community_chat?.messages ?? [];
  const [nextPlan, likes] = await Promise.all([
    prisma.activities.findFirst({ where: { ...upcomingActivityWhere(viewer, new Date()), community_id: id }, orderBy: [{ start_time: "asc" }, { id: "asc" }], select: planPreview }),
    rows.length ? prisma.community_chat_message_likes.findMany({ where: { message_id: { in: rows.map((row) => row.id) } }, select: { message_id: true, user_id: true } }) : [],
  ]);
  const member = group.community_members.find((row) => row.user_id === viewer);
  const members = group.community_members.map((row) => ({ id: row.user_id, username: row.users.username, name: nameOf(row.users), avatar: avatarOf(row.users), role: row.role, isCurrentUser: row.user_id === viewer }));
  return { type: "community", id, title: group.name, avatar: group.icon_url ?? group.cover_url, description: group.description,
    communitySlug: group.slug, memberCount: group._count.community_members, canChat: true, context: nextPlan ? previewOf(nextPlan) : undefined, members,
    canAddMembers: member?.role === "OWNER" || member?.role === "ADMIN" || member?.role === "MODERATOR",
    initialScrollTargetMessageId: firstUnread(viewer, rows, member?.last_read_at ?? member?.joined_at ?? epoch), messages: await projectMessages(viewer, rows, likes) };
}
