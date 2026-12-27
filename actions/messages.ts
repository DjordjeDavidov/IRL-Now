"use server";

import { revalidatePath } from "next/cache";
import { chatHref, chatIdPattern } from "@/lib/chat";
import { prisma } from "@/lib/prisma";
import { getCurrentUserOrRedirect } from "@/server/auth";
import {
  canShareChatPlan, communityChatWhere, directChatWhere, hasPlanChat, lockChatSend,
  planChatOpen, planChatWhere, readChatSend, unavailableChat, type ChatSend,
} from "@/server/chat-access";
import { storeChatPhoto } from "@/server/chat-media";
import { availableUserWhere } from "@/server/content-access";
import { blockDirectMessageUser, getOrCreateDirectConversation, hideDirectMessageThread } from "@/server/direct-messages";
import { invalidateDiscoverMap } from "@/server/discover-map-invalidation";

function revalidateMessagingSurfaces(threadId: string, type: "dm" | "community" | "plan" = "dm") {
  revalidatePath("/chats");
  revalidatePath(chatHref(type, threadId));
}

const invalidMessage: ChatSend = { ok: false, message: "Check the message and any attachment, then try again." };
const sendFailed: ChatSend = { ok: false, message: "Could not send. Your message is still here. Try again." };

export async function getOrCreateDirectConversationAction(targetUserId: string) {
  const viewer = await getCurrentUserOrRedirect();
  if (!chatIdPattern.test(targetUserId)) return { threadId: null };
  try {
    const thread = await getOrCreateDirectConversation(viewer.id, targetUserId.toLowerCase());
    revalidateMessagingSurfaces(thread.id);
    return { threadId: thread.id };
  } catch {
    return { threadId: null };
  }
}

export async function sendDirectMessageAction(form: FormData): Promise<ChatSend> {
  const viewer = await getCurrentUserOrRedirect();
  const input = readChatSend(form, "threadId", true);
  if (!input) return invalidMessage;
  const { chatId, id, message, reply, image } = input;
  try {
    const result = await prisma.$transaction(async (tx): Promise<ChatSend> => {
      await lockChatSend(tx, id);
      const thread = await tx.direct_message_threads.findFirst({
        where: { id: chatId, AND: [directChatWhere(viewer.id)] },
        select: { _count: { select: { participants: true } } },
      });
      if (thread?._count.participants !== 2) return unavailableChat;
      const existing = await tx.direct_messages.findUnique({ where: { id }, select: { thread_id: true, sender_id: true } });
      if (existing) return existing.thread_id === chatId && existing.sender_id === viewer.id ? { ok: true } : unavailableChat;
      if (reply && !await tx.direct_messages.count({ where: { id: reply, thread_id: chatId, is_deleted: false, users: { is: availableUserWhere(viewer.id) } } })) {
        return { ok: false, message: "That reply is unavailable. Remove the reply to send your message." };
      }
      if (!await canShareChatPlan(tx, viewer.id, message)) return { ok: false, message: "That plan is unavailable." };
      const photo = image ? await storeChatPhoto(id, image) : null;
      if (image && !photo) return { ok: false, message: "The attachment could not be saved. Retry or remove it." };
      const updated = await tx.direct_message_threads.updateMany({
        where: { id: chatId, AND: [directChatWhere(viewer.id)] }, data: { updated_at: new Date() },
      });
      if (!updated.count) return unavailableChat;
      await tx.direct_messages.create({ data: { id, thread_id: chatId, sender_id: viewer.id, message, reply_to_message_id: reply, image_path: photo?.path, image_url: photo?.url }, select: { id: true } });
      await tx.direct_message_thread_participants.updateMany({ where: { thread_id: chatId, hidden_at: { not: null } }, data: { hidden_at: null } });
      return { ok: true };
    }, { timeout: 15000 });
    if (result.ok) revalidateMessagingSurfaces(chatId);
    return result;
  } catch {
    return sendFailed;
  }
}

export async function sendCommunityChatMessageAction(form: FormData): Promise<ChatSend> {
  const viewer = await getCurrentUserOrRedirect();
  const input = readChatSend(form, "communityId");
  if (!input) return invalidMessage;
  const { chatId, id, message, reply } = input;
  try {
    const result = await prisma.$transaction(async (tx): Promise<ChatSend> => {
      await lockChatSend(tx, id);
      await tx.$queryRaw`SELECT community_id FROM public.community_members WHERE community_id = ${chatId}::uuid AND user_id = ${viewer.id}::uuid FOR UPDATE`;
      if (!await tx.communities.count({ where: { id: chatId, AND: [communityChatWhere(viewer.id)] } })) return unavailableChat;
      const existing = await tx.community_chat_messages.findUnique({
        where: { id }, select: { sender_id: true, community_chats: { select: { community_id: true } } },
      });
      if (existing) return existing.sender_id === viewer.id && existing.community_chats.community_id === chatId ? { ok: true } : unavailableChat;
      if (reply && !await tx.community_chat_messages.count({ where: { id: reply, is_deleted: false, community_chats: { is: { community_id: chatId } }, users: { is: availableUserWhere(viewer.id) } } })) {
        return { ok: false, message: "That reply is unavailable. Remove the reply to send your message." };
      }
      if (!await canShareChatPlan(tx, viewer.id, message)) return { ok: false, message: "That plan is unavailable." };
      const channel = await tx.community_chats.upsert({ where: { community_id: chatId }, create: { community_id: chatId }, update: { updated_at: new Date() }, select: { id: true } });
      await tx.community_chat_messages.create({ data: { id, community_chat_id: channel.id, sender_id: viewer.id, message, reply_to_message_id: reply }, select: { id: true } });
      return { ok: true };
    });
    if (result.ok) revalidateMessagingSurfaces(chatId, "community");
    return result;
  } catch {
    return sendFailed;
  }
}

export async function sendPlanChatMessageAction(form: FormData): Promise<ChatSend> {
  const viewer = await getCurrentUserOrRedirect();
  const input = readChatSend(form, "planId");
  if (!input || input.reply) return invalidMessage;
  const { chatId, id, message } = input;
  try {
    if (!await hasPlanChat()) return unavailableChat;
    const result = await prisma.$transaction(async (tx): Promise<ChatSend> => {
      await lockChatSend(tx, id);
      await tx.$queryRaw`SELECT id FROM public.activities WHERE id = ${chatId}::uuid FOR UPDATE`;
      const plan = await tx.activities.findFirst({ where: { id: chatId, AND: [planChatWhere(viewer.id)] }, select: { status: true, start_time: true } });
      if (!plan) return unavailableChat;
      const existing = await tx.plan_chat_messages.findUnique({ where: { id }, select: { activity_id: true, sender_id: true } });
      if (existing) return existing.activity_id === chatId && existing.sender_id === viewer.id ? { ok: true } : unavailableChat;
      if (!planChatOpen(plan.status)) return { ok: false, message: "This plan conversation is read-only." };
      if (!await canShareChatPlan(tx, viewer.id, message)) return { ok: false, message: "That plan is unavailable." };
      await tx.plan_chat_messages.create({ data: { id, activity_id: chatId, sender_id: viewer.id, message }, select: { id: true } });
      return { ok: true };
    });
    if (result.ok) revalidateMessagingSurfaces(chatId, "plan");
    return result;
  } catch {
    return sendFailed;
  }
}

export async function blockDirectMessageUserAction(threadId: string) {
  const viewer = await getCurrentUserOrRedirect();
  if (!chatIdPattern.test(threadId)) return false;
  try {
    await blockDirectMessageUser(viewer.id, threadId);
    await invalidateDiscoverMap();
    revalidateMessagingSurfaces(threadId);
    return true;
  } catch {
    return false;
  }
}

export async function deleteDirectMessageThreadAction(threadId: string) {
  const viewer = await getCurrentUserOrRedirect();
  if (!chatIdPattern.test(threadId)) return false;
  try {
    await hideDirectMessageThread(viewer.id, threadId);
    revalidateMessagingSurfaces(threadId);
    return true;
  } catch {
    return false;
  }
}

export async function toggleMessageLikeAction(type: "dm" | "community", chatId: string, id: string) {
  const viewer = await getCurrentUserOrRedirect();
  if (!chatIdPattern.test(chatId) || !chatIdPattern.test(id) || (type !== "dm" && type !== "community")) return false;
  const sender = { is: availableUserWhere(viewer.id) };
  try {
    const updated = await prisma.$transaction(async (tx) => {
      await lockChatSend(tx, id);
      if (type === "dm") {
        if (!await tx.direct_messages.count({ where: { id, thread_id: chatId, users: sender, is_deleted: false, direct_message_threads: { is: directChatWhere(viewer.id) } } })) return false;
        const existing = await tx.direct_message_likes.deleteMany({ where: { message_id: id, user_id: viewer.id } });
        if (!existing.count) await tx.direct_message_likes.create({ data: { message_id: id, user_id: viewer.id } });
      } else {
        if (!await tx.community_chat_messages.count({ where: { id, users: sender, is_deleted: false, community_chats: { is: { community_id: chatId, communities: { is: communityChatWhere(viewer.id) } } } } })) return false;
        const existing = await tx.community_chat_message_likes.deleteMany({ where: { message_id: id, user_id: viewer.id } });
        if (!existing.count) await tx.community_chat_message_likes.create({ data: { message_id: id, user_id: viewer.id } });
      }
      return true;
    });
    if (updated) revalidateMessagingSurfaces(chatId, type);
    return updated;
  } catch {
    return false;
  }
}

export async function deleteMessageAction(type: "dm" | "community", chatId: string, id: string) {
  const viewer = await getCurrentUserOrRedirect();
  if (!chatIdPattern.test(chatId) || !chatIdPattern.test(id) || (type !== "dm" && type !== "community")) return false;
  try {
    const updated = await prisma.$transaction(async (tx) => {
      await lockChatSend(tx, id);
      const where = { id, sender_id: viewer.id, is_deleted: false };
      const data = { message: "", is_deleted: true, deleted_at: new Date() };
      if (type === "dm") {
        const changed = await tx.direct_messages.updateMany({ where: { ...where, thread_id: chatId, direct_message_threads: { is: directChatWhere(viewer.id) } }, data: { ...data, image_url: null, image_path: null } });
        if (!changed.count) return false;
        await tx.direct_message_likes.deleteMany({ where: { message_id: id } });
      } else {
        const changed = await tx.community_chat_messages.updateMany({ where: { ...where, community_chats: { is: { community_id: chatId, communities: { is: communityChatWhere(viewer.id) } } } }, data });
        if (!changed.count) return false;
        await tx.community_chat_message_likes.deleteMany({ where: { message_id: id } });
      }
      return true;
    });
    if (updated) revalidateMessagingSurfaces(chatId, type);
    return updated;
  } catch {
    return false;
  }
}
