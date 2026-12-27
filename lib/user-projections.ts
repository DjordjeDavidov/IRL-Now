import type { Prisma } from "@prisma/client";

// Allowlist reads: adding a database column must never make it public implicitly.
export const publicUserSelect = {
  id: true,
  username: true,
  created_at: true,
} as const satisfies Prisma.usersSelect;

export const publicProfileSelect = {
  full_name: true,
  bio: true,
  avatar_url: true,
  cover_url: true,
  city: true,
  country: true,
  social_mode: true,
  profile_visibility: true,
} as const satisfies Prisma.profilesSelect;

export const currentUserSelect = {
  id: true,
  username: true,
  email: true, // Only the authenticated account's settings need this field.
  profiles: { select: publicProfileSelect },
  communities: { select: { id: true, name: true } },
  community_members: {
    select: {
      community_id: true, user_id: true, role: true, joined_at: true,
      communities: { select: { id: true, name: true } },
    },
  },
  activities: { select: { id: true, title: true } },
  activity_participants: {
    select: {
      activity_id: true, user_id: true,
      activities: { select: { id: true, title: true } },
    },
  },
  user_languages: { select: { language_id: true } },
  user_interests: { select: { interest_id: true } },
  user_vibe_tags: { select: { vibe_tag_id: true } },
  user_activity_preferences: { select: { category_id: true } },
} as const satisfies Prisma.usersSelect;

type CurrentUserRecord = Prisma.usersGetPayload<{ select: typeof currentUserSelect }>;
type AccountUser = CurrentUserRecord & { profile: CurrentUserRecord["profiles"] };

export function toNavbarUser(user: Pick<CurrentUserRecord, "id" | "username" | "profiles">) {
  return {
    id: user.id,
    username: user.username,
    profile: user.profiles ? {
      full_name: user.profiles.full_name,
      avatar_url: user.profiles.avatar_url,
    } : null,
  };
}

export function toProfileSetupUser(user: AccountUser) {
  return {
    id: user.id,
    username: user.username,
    profile: user.profile ? {
      full_name: user.profile.full_name,
      bio: user.profile.bio,
      city: user.profile.city,
      country: user.profile.country,
      social_mode: user.profile.social_mode,
      avatar_url: user.profile.avatar_url,
    } : null,
    user_languages: user.user_languages.map(({ language_id }) => ({ language_id })),
    user_interests: user.user_interests.map(({ interest_id }) => ({ interest_id })),
    user_vibe_tags: user.user_vibe_tags.map(({ vibe_tag_id }) => ({ vibe_tag_id })),
    user_activity_preferences: user.user_activity_preferences.map(({ category_id }) => ({ category_id })),
  };
}

export function toSettingsUser(user: AccountUser) {
  return {
    ...toProfileSetupUser(user),
    email: user.email,
    profile: user.profile ? {
      ...toProfileSetupUser(user).profile!,
      cover_url: user.profile.cover_url,
      profile_visibility: user.profile.profile_visibility,
    } : null,
  };
}

export function toEditProfileUser(user: AccountUser) {
  return {
    username: user.username,
    profile: user.profile ? {
      full_name: user.profile.full_name,
      bio: user.profile.bio,
      avatar_url: user.profile.avatar_url,
      cover_url: user.profile.cover_url,
      city: user.profile.city,
      country: user.profile.country,
    } : null,
  };
}

export function toActivityViewer(user: AccountUser) {
  return { id: user.id, username: user.username, profile: toNavbarUser(user).profile };
}

export function toPostComposerUser(user: AccountUser) {
  return {
    ...toActivityViewer(user),
    communities: user.communities.map(({ id, name }) => ({ id, name })),
    community_members: user.community_members.map(({ communities }) => ({
      communities: { id: communities.id, name: communities.name },
    })),
  };
}
