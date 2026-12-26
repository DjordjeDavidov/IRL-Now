import "server-only";

import type { Prisma } from "@prisma/client";
import type { HomeFeedTab } from "@/lib/home-feed";
import { upcomingActivityWhere } from "@/server/content-access";

export function followingFeedFilter(viewerId: string, tab: HomeFeedTab): Prisma.postsWhereInput {
  return tab === "following"
    ? { users: { is: { follows_follows_following_idTousers: { some: { follower_id: viewerId } } } } }
    : {};
}

export function homePlansWhere(viewerId: string, now: Date): Prisma.activitiesWhereInput {
  return {
    ...upcomingActivityWhere(viewerId, now),
    OR: [{ creator_id: viewerId }, { activity_participants: { some: { user_id: viewerId } } }],
  };
}

export function homeNearbyWhere(
  viewerId: string,
  city: string | null,
  country: string | null,
  now: Date,
): Prisma.activitiesWhereInput | null {
  if (!city?.trim()) return null;

  return {
    ...upcomingActivityWhere(viewerId, now),
    city: { equals: city.trim(), mode: "insensitive" },
    ...(country?.trim() ? { OR: [{ country: null }, { country: { equals: country.trim(), mode: "insensitive" } }] } : {}),
    activity_participants: { none: { user_id: viewerId } },
    creator_id: { not: viewerId },
  };
}
