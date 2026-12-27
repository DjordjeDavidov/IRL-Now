import "server-only";

import type { Prisma } from "@prisma/client";
import { chatIdPattern, chatPhotoLimit, chatPhotoTypes, maxChatMessageLength, sharedPlanId } from "@/lib/chat";
import { prisma } from "@/lib/prisma";
import { availableUserWhere, visibleActivityWhere, visibleCommunityWhere } from "@/server/content-access";

export type ChatDatabase = Prisma.TransactionClient;

export function directChatWhere(viewer: string): Prisma.direct_message_threadsWhereInput {
  return { AND: [
    { participants: { some: { user_id: viewer, hidden_at: null, users: { is: { status: "ACTIVE" } } } } },
    { participants: { some: { user_id: { not: viewer }, users: { is: availableUserWhere(viewer) } } } },
    { participants: { every: { users: { is: availableUserWhere(viewer) } } } },
  ] };
}

export function communityChatWhere(viewer: string): Prisma.communitiesWhereInput {
  return { AND: [visibleCommunityWhere(viewer), { community_members: { some: { user_id: viewer, users: { is: { status: "ACTIVE" } } } } }] };
}

export function planChatWhere(viewer: string): Prisma.activitiesWhereInput {
  return { AND: [visibleActivityWhere(viewer), { OR: [
    { creator_id: viewer },
    { activity_participants: { some: { user_id: viewer, users: { is: { status: "ACTIVE" } } } } },
  ] }] };
}

export const planChatOpen = (status: string) => status === "OPEN" || status === "FULL";

export async function hasPlanChat(db: ChatDatabase = prisma) {
  const [row] = await db.$queryRaw<{ ready: boolean }[]>`
    SELECT to_regclass('public.plan_chat_messages') IS NOT NULL AND to_regclass('public.plan_chat_reads') IS NOT NULL AS ready
  `;
  return Boolean(row?.ready);
}

export async function hasConnectionNotificationTypes(db: ChatDatabase) {
  const [row] = await db.$queryRaw<{ ready: boolean }[]>`
    SELECT count(*) = 2 AS ready FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typname = 'notification_type'
      AND e.enumlabel IN ('CONNECTION_REQUESTED', 'CONNECTION_ACCEPTED')
  `;
  return Boolean(row?.ready);
}

export async function lockChatSend(tx: ChatDatabase, messageId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`chat-message:${messageId}`}))`;
}

export type ChatSend = { ok: true } | { ok: false; message: string };
export const unavailableChat: ChatSend = { ok: false, message: "This conversation is unavailable." };

export function readChatSend(form: FormData, field: string, photoAllowed = false) {
  const chatId = form.get(field);
  const id = form.get("messageId");
  const text = form.get("message");
  const reply = form.get("replyToMessageId");
  const file = form.get("image");
  const message = typeof text === "string" ? text.trim() : "";
  const image = file instanceof File && file.size ? file : undefined;
  if (typeof chatId !== "string" || !chatIdPattern.test(chatId) || typeof id !== "string" || !chatIdPattern.test(id) ||
      (reply !== null && (typeof reply !== "string" || !chatIdPattern.test(reply))) ||
      (!message && !image) || message.length > maxChatMessageLength ||
      (image && (!photoAllowed || image.size > chatPhotoLimit || !chatPhotoTypes.split(",").includes(image.type)))) return null;
  return { chatId: chatId.toLowerCase(), id: id.toLowerCase(), message, reply: reply?.toLowerCase(), image };
}

export async function canShareChatPlan(tx: ChatDatabase, viewer: string, message: string) {
  const id = sharedPlanId(message);
  return !id || Boolean(await tx.activities.count({ where: { id, AND: [visibleActivityWhere(viewer)] } }));
}
