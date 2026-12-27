import "server-only";

import type { ChatKind } from "@/lib/chat";
import { prisma } from "@/lib/prisma";
import { communityChatWhere, directChatWhere, hasPlanChat, planChatWhere } from "@/server/chat-access";
import { availableUserWhere } from "@/server/content-access";

export function markChatRead(viewer: string, type: ChatKind, chat: string, through: string) {
  const sender = { is: availableUserWhere(viewer) };
  return prisma.$transaction(async (tx) => {
    if (type === "smart") {
      const { markNowRead } = await import("@/server/now-access");
      return markNowRead(tx, viewer, chat, through);
    }
    if (type === "dm") {
      if (!await tx.direct_messages.count({ where: { id: through, thread_id: chat, users: sender, direct_message_threads: { is: directChatWhere(viewer) } } })) return false;
      await tx.$executeRaw`
        UPDATE public.direct_message_thread_participants AS p SET last_read_at = GREATEST(p.last_read_at, m.created_at)
        FROM public.direct_messages AS m
        WHERE p.thread_id = ${chat}::uuid AND p.user_id = ${viewer}::uuid AND p.hidden_at IS NULL
          AND m.id = ${through}::uuid AND m.thread_id = p.thread_id
      `;
    } else if (type === "community") {
      if (!await tx.community_chat_messages.count({ where: { id: through, users: sender, community_chats: { is: { community_id: chat, communities: { is: communityChatWhere(viewer) } } } } })) return false;
      await tx.$executeRaw`
        UPDATE public.community_members AS p SET last_read_at = GREATEST(p.last_read_at, m.created_at)
        FROM public.community_chat_messages AS m JOIN public.community_chats AS c ON c.id = m.community_chat_id
        WHERE p.community_id = ${chat}::uuid AND p.user_id = ${viewer}::uuid
          AND m.id = ${through}::uuid AND c.community_id = p.community_id
      `;
    } else {
      if (!await hasPlanChat(tx) || !await tx.plan_chat_messages.count({ where: { id: through, activity_id: chat, sender, activity: { is: planChatWhere(viewer) } } })) return false;
      await tx.$executeRaw`
        INSERT INTO public.plan_chat_reads (activity_id, user_id, last_read_at)
          SELECT activity_id, ${viewer}::uuid, created_at FROM public.plan_chat_messages
          WHERE id = ${through}::uuid AND activity_id = ${chat}::uuid
        ON CONFLICT (activity_id, user_id) DO UPDATE SET last_read_at = GREATEST(plan_chat_reads.last_read_at, EXCLUDED.last_read_at)
      `;
    }
    return true;
  });
}
