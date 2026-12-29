import "server-only";
import type { Prisma } from "@prisma/client";

export function availableUserWhere(viewerId: string): Prisma.usersWhereInput {
  return {
    status: "ACTIVE",
    blocks_blocks_blocked_idTousers: { none: { blocker_id: viewerId } },
    blocks_blocks_blocker_idTousers: { none: { blocked_id: viewerId } },
  };
}

export function visibleProfileWhere(viewerId: string): Prisma.usersWhereInput {
  return {
    ...availableUserWhere(viewerId),
    profiles: { isNot: null },
    OR: [
      { id: viewerId },
      { profiles: { is: { profile_visibility: "PUBLIC" } } },
      { follows_follows_follower_idTousers: { some: { following_id: viewerId } } },
    ],
  };
}

// The existing followers/friends audience accepts a follow in either direction.
function inviteAudience(viewerId: string): Prisma.usersWhereInput[] {
  return [
    { follows_follows_follower_idTousers: { some: { following_id: viewerId } } },
    { follows_follows_following_idTousers: { some: { follower_id: viewerId } } },
  ];
}

export function visibleCommunityWhere(viewerId: string): Prisma.communitiesWhereInput {
  return {
    users: { is: availableUserWhere(viewerId) },
    OR: [
      { visibility: "PUBLIC" },
      { owner_id: viewerId },
      { community_members: { some: { user_id: viewerId } } },
    ],
  };
}

export function publicCommunityWhere(viewerId: string): Prisma.communitiesWhereInput {
  return { visibility: "PUBLIC", users: { is: availableUserWhere(viewerId) } };
}

export function visibleActivityWhere(viewerId: string): Prisma.activitiesWhereInput {
  return {
    users: { is: availableUserWhere(viewerId) },
    AND: [
      { OR: [{ community_id: null }, { communities: { is: visibleCommunityWhere(viewerId) } }] },
      { OR: [
        { invite_visibility: "PUBLIC" },
        { creator_id: viewerId },
        { invite_visibility: "FOLLOWERS_FRIENDS", users: { is: { OR: inviteAudience(viewerId) } } },
      ] },
    ],
  };
}

export function upcomingActivityWhere(viewerId: string, now: Date): Prisma.activitiesWhereInput {
  return { ...visibleActivityWhere(viewerId), status: { in: ["OPEN", "FULL"] }, start_time: { gte: now } };
}

export function visiblePostWhere(viewerId: string, extra: Prisma.postsWhereInput = {}): Prisma.postsWhereInput {
  return {
    users: { is: visibleProfileWhere(viewerId) },
    AND: [
      extra,
      { OR: [{ community_id: null }, { communities: { is: visibleCommunityWhere(viewerId) } }] },
      { OR: [{ activity_id: null }, { activities: { is: visibleActivityWhere(viewerId) } }] },
      { OR: [
        { invite_visibility: "PUBLIC" },
        { author_id: viewerId },
        { invite_visibility: "FOLLOWERS_FRIENDS", users: { is: { OR: inviteAudience(viewerId) } } },
      ] },
    ],
  };
}

export function visibleNotificationWhere(viewerId: string): Prisma.notificationsWhereInput {
  return { user_id: viewerId, AND: [
    { OR: [{ actor_id: null }, { users_notifications_actor_idTousers: { is: visibleProfileWhere(viewerId) } }] },
    { OR: [{ related_user_id: null }, { users_notifications_related_user_idTousers: { is: visibleProfileWhere(viewerId) } }] },
    { OR: [{ related_post_id: null }, { posts: { is: visiblePostWhere(viewerId) } }] },
    { OR: [{ related_community_id: null }, { communities: { is: visibleCommunityWhere(viewerId) } }] },
    { OR: [{ related_activity_id: null }, { activities: { is: visibleActivityWhere(viewerId) } }] },
  ] };
}
