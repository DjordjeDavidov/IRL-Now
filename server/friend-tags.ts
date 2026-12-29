import "server-only";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { maxFriendTags } from "@/lib/social-feed";
import { visiblePostWhere, visibleProfileWhere } from "@/server/content-access";
import { activityIdPattern } from "@/server/plan-queries";
import { hasSocialFeed } from "@/server/social-schema";

export function readFriendTags(values: FormDataEntryValue[]) {
  const ids = [...new Set(values)];
  return ids.length <= maxFriendTags && ids.every((id): id is string => typeof id === "string" && activityIdPattern.test(id))
    ? (ids as string[]).map((id) => id.toLowerCase()) : null;
}

function connectedPerson(viewer: string): Prisma.usersWhereInput {
  return {
    AND: [visibleProfileWhere(viewer), {
      OR: [
        { connection_low: { some: { user_high_id: viewer, accepted_at: { not: null } } } },
        { connection_high: { some: { user_low_id: viewer, accepted_at: { not: null } } } },
      ],
    }],
  };
}
const personSelect = { id: true, username: true, profiles: { select: { full_name: true, avatar_url: true } } } as const;

export async function searchFriendTags(viewer: string, query: string) {
  if (query.length < 2 || query.length > 40 || !await hasSocialFeed()) return [];
  const condition = { contains: query, mode: "insensitive" as const };
  const connection = connectedPerson(viewer);
  const [exact, rest] = await Promise.all([
    prisma.users.findFirst({ where: { ...connection, username: { equals: query, mode: "insensitive" } }, select: personSelect }),
    prisma.users.findMany({ where: { AND: [connection, { OR: [{ username: condition }, { profiles: { is: { full_name: condition } } }] }] },
      select: personSelect, orderBy: { username: "asc" }, take: 8 }),
  ]);
  return [exact, ...rest].filter((row, index, all): row is NonNullable<typeof row> => Boolean(row && all.findIndex((item) => item?.id === row.id) === index))
    .slice(0, 8).map(({ id, username, profiles }) => ({ id, username, name: profiles?.full_name ?? username, avatar: profiles?.avatar_url ?? null }));
}

export async function saveFriendTags(db: Prisma.TransactionClient, viewer: string, postId: string, ids: string[]) {
  const existing = await db.post_friend_tags.findMany({ where: { post_id: postId }, select: { user_id: true, removed_at: true } });
  const activeIds = existing.filter((tag) => !tag.removed_at).map((tag) => tag.user_id);
  const removed = activeIds.filter((id) => !ids.includes(id));
  if (removed.length) {
    await db.post_friend_tags.updateMany({ where: { post_id: postId, user_id: { in: removed } }, data: { removed_at: new Date() } });
    await db.notifications.deleteMany({ where: { related_post_id: postId, type: "POST_TAGGED", user_id: { in: removed } } });
  }
  const added = ids.filter((id) => !existing.some((tag) => tag.user_id === id));
  if (!added.length) return;
  const eligible = await db.users.findMany({ where: { ...connectedPerson(viewer), id: { in: added } }, select: { id: true } });
  for (const { id } of eligible) {
    if (!await db.posts.findFirst({ where: visiblePostWhere(id, { id: postId }), select: { id: true } })) continue;
    const { count } = await db.post_friend_tags.createMany({ data: [{ post_id: postId, user_id: id }], skipDuplicates: true });
    if (count) await db.notifications.create({ data: { user_id: id, actor_id: viewer, type: "POST_TAGGED",
      title: "You were tagged in a post", related_post_id: postId } });
  }
}

export async function visibleFriendTags(viewer: string, ids: string[]) {
  if (!ids.length || !await hasSocialFeed()) return new Map<string, Awaited<ReturnType<typeof searchFriendTags>>>();
  const rows = await prisma.post_friend_tags.findMany({ where: { post_id: { in: ids }, removed_at: null,
    user: { is: visibleProfileWhere(viewer) }, post: { is: visiblePostWhere(viewer) },
  }, select: { post_id: true, user: { select: personSelect } } });
  const output = new Map<string, Awaited<ReturnType<typeof searchFriendTags>>>();
  for (const row of rows) {
    const group = output.get(row.post_id) ?? [];
    group.push({ id: row.user.id, username: row.user.username, name: row.user.profiles?.full_name ?? row.user.username, avatar: row.user.profiles?.avatar_url ?? null });
    output.set(row.post_id, group);
  }
  return output;
}
