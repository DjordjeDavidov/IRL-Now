import "server-only";

import { prisma } from "@/lib/prisma";
import { visibleActivityWhere, visibleCommunityWhere } from "@/server/content-access";

export function findCreateCommunity(viewerId: string, by: { slug: string } | { id: string }) {
  return prisma.communities.findFirst({
    where: { AND: [by, visibleCommunityWhere(viewerId), { community_members: { some: { user_id: viewerId } } }] },
    select: { id: true, name: true, slug: true, visibility: true },
  });
}

export function linkablePlanWhere(viewerId: string, communityId: string | null) {
  return {
    AND: [visibleActivityWhere(viewerId), { creator_id: viewerId, community_id: communityId }],
  };
}

export function getLinkablePlans(viewerId: string, communityId: string | null) {
  return prisma.activities.findMany({
    where: linkablePlanWhere(viewerId, communityId),
    select: { id: true, title: true, invite_visibility: true },
    orderBy: [{ start_time: "desc" }, { id: "asc" }],
  });
}
