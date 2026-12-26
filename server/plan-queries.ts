import "server-only";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { publicUserSelect } from "@/lib/user-projections";
import { visibleActivityWhere, visibleCommunityWhere, visiblePostWhere, visibleProfileWhere } from "@/server/content-access";

export const activityIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const communitySelect = { id: true, name: true, visibility: true, slug: true } as const;

const planSummary = {
  id: true,
  title: true,
  description: true,
  creator_id: true,
  city: true,
  country: true,
  location_text: true,
  start_time: true,
  max_participants: true,
  image_url: true,
  status: true,
  invite_visibility: true,
  activity_categories: { select: { id: true, name: true, slug: true } },
  communities: { select: communitySelect },
  _count: { select: { activity_participants: true } },
} satisfies Prisma.activitiesSelect;

export type PlanSummary = Prisma.activitiesGetPayload<{ select: typeof planSummary }>;

const personSelect = {
  id: true,
  username: true,
  profiles: { select: { full_name: true, avatar_url: true } },
} satisfies Pick<Prisma.usersSelect, keyof typeof publicUserSelect | "profiles">;

export function hostPlanWhere(viewerId: string, id: string): Prisma.activitiesWhereInput {
  return { ...visibleActivityWhere(viewerId), id, creator_id: viewerId };
}

export async function getPlanOptions(viewerId: string) {
  const [categories, communities] = await Promise.all([
    prisma.activity_categories.findMany({ select: { id: true, name: true, slug: true }, orderBy: { name: "asc" } }),
    prisma.communities.findMany({
      where: {
        AND: [visibleCommunityWhere(viewerId), { visibility: "PRIVATE", community_members: { some: { user_id: viewerId } } }],
      },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return { categories, communities };
}

export async function getPlan(viewerId: string, id: string, manage = false) {
  if (!activityIdPattern.test(id)) return null;
  const activity = await prisma.activities.findFirst({
    where: manage ? hostPlanWhere(viewerId, id) : { ...visibleActivityWhere(viewerId), id },
    select: {
      ...planSummary,
      activity_participants: {
        where: { user_id: viewerId },
        select: { user_id: true },
      },
      posts: {
        where: visiblePostWhere(viewerId, { post_type: { in: ["ACTIVITY_POST", "INVITE_POST"] } }),
        orderBy: { created_at: "asc" },
        take: 1,
        select: {
          id: true,
          post_saves: { where: { user_id: viewerId }, select: { user_id: true } },
        },
      },
    },
  });
  if (!activity) return null;

  const [host, people, communityMembership] = await Promise.all([
    prisma.users.findFirst({ where: { ...visibleProfileWhere(viewerId), id: activity.creator_id }, select: personSelect }),
    prisma.activity_participants.findMany({
      where: { activity_id: activity.id, user_id: { not: activity.creator_id }, users: { is: visibleProfileWhere(viewerId) } },
      orderBy: [{ joined_at: "asc" }, { user_id: "asc" }],
      take: manage ? undefined : 7,
      select: { users: { select: personSelect } },
    }),
    activity.communities ? prisma.community_members.findFirst({
      where: { community_id: activity.communities.id, user_id: viewerId },
      select: { user_id: true },
    }) : null,
  ]);

  return {
    ...activity,
    host,
    people: people.map(({ users }) => users),
    communityChat: communityMembership && activity.communities ? `/communities/${activity.communities.slug}/chat` : null,
  };
}

export function myPlansWhere(viewerId: string, now: Date, past: boolean): Prisma.activitiesWhereInput {
  return {
    AND: [
      visibleActivityWhere(viewerId),
      { OR: [{ creator_id: viewerId }, { activity_participants: { some: { user_id: viewerId } } }] },
      past
        ? { OR: [{ status: { in: ["CANCELLED", "COMPLETED"] } }, { start_time: { lte: now } }] }
        : { status: { in: ["OPEN", "FULL"] }, start_time: { gt: now } },
    ],
  };
}

export function getMyPlans(viewerId: string, now: Date, past: boolean) {
  return prisma.activities.findMany({
    where: myPlansWhere(viewerId, now, past),
    select: planSummary,
    orderBy: [{ start_time: past ? "desc" : "asc" }, { id: "asc" }],
  });
}
