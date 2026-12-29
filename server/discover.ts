import "server-only";

import type { Prisma } from "@prisma/client";
import {
  cityById, discoverDayWindow, discoverCities, groupMapVenues, readCityFilter,
  type DiscoverFilters, type DiscoverPerson, type DiscoverPlan, type DiscoverBusinessEvent, type DiscoverCommunity, type Viewport,
} from "@/lib/discover";
import { getCommunityCategoryLabel } from "@/lib/community-categories";
import { handleRank, peopleSearchTerm } from "@/lib/people-search";
import { planState } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { calculateUserMatchScore } from "@/lib/user-match";
import { availableUserWhere, publicCommunityWhere, upcomingActivityWhere, visibleCommunityWhere } from "@/server/content-access";
import { toMatchableUser } from "@/server/queries";
import { publicBusinessWhere } from "@/server/business";
import { getConnectionStates } from "@/server/connections";
import { hasBusinessTables } from "@/server/sprint-five";
import { findCatalogMatches } from "@/lib/now-mode";
import { interestCatalog, hasNowMode } from "@/server/now-interests";

function matchSelect(viewerId: string) { return {
  id: true,
  username: true,
  profiles: { select: { full_name: true, bio: true, avatar_url: true, city: true, country: true, social_mode: true } },
  user_interests: { select: { interest_id: true, interests: { select: { name: true } } } },
  user_vibe_tags: { select: { vibe_tag_id: true } },
  user_activity_preferences: { select: { category_id: true } },
  user_languages: { select: { language_id: true } },
  community_members: {
    where: { communities: { is: visibleCommunityWhere(viewerId) } },
    select: { community_id: true, communities: { select: { category: true, custom_category: true } } },
  },
} satisfies Prisma.usersSelect; }

function cityCondition(value: string) {
  const city = readCityFilter(value);
  if (!city) return {};
  return { city: { in: city.aliases, mode: "insensitive" as const },
    ...(city.country && { country: { equals: city.country, mode: "insensitive" as const } }) };
}

function contains(query: string) {
  return { contains: query, mode: "insensitive" as const };
}

export function discoverPlanWhere(viewerId: string, filters: DiscoverFilters, now: Date, map = false, interestIds: string[] = []): Prisma.activitiesWhereInput {
  const city = cityById(filters.city) ?? (map ? discoverCities[0] : undefined);
  const time = filters.time || (map ? "two" : undefined);
  const zone = city?.zone ?? discoverCities[0].zone;
  const window = time ? discoverDayWindow(now, zone, time) : null;
  const search = contains(filters.q);
  return {
    AND: [
      upcomingActivityWhere(viewerId, now),
      {
        ...cityCondition(map ? city?.id ?? "" : filters.city),
        start_time: { gt: now, ...(window && { gte: window.start, lt: window.end }) },
        ...(filters.category && { activity_categories: { is: { slug: filters.category } } }),
        ...(filters.q && { OR: [
          { title: search }, { description: search }, { location_text: search }, { city: search },
          { activity_categories: { is: { name: search } } },
          ...(interestIds.length ? [{ now_plan_interests: { some: { interest_id: { in: interestIds } } } }] : []),
        ] }),
      },
      ...(map ? [{
        invite_visibility: "PUBLIC" as const,
        location_text: { not: null },
        OR: [{ community_id: null }, { communities: { is: publicCommunityWhere(viewerId) } }],
      }] : []),
    ],
  };
}

function planSelect(viewerId: string) {
  return {
    id: true, title: true, city: true, start_time: true, status: true, creator_id: true,
    image_url: true, location_text: true, max_participants: true,
    activity_categories: { select: { slug: true, name: true } },
    activity_participants: { where: { user_id: viewerId }, select: { activity_id: true }, take: 1 },
    _count: { select: { activity_participants: true } },
  } satisfies Prisma.activitiesSelect;
}

function planCard(row: Prisma.activitiesGetPayload<{ select: ReturnType<typeof planSelect> }>, viewerId: string, now: Date): DiscoverPlan {
  const count = row._count.activity_participants;
  return {
    type: "plan", id: row.id, title: row.title, image: row.image_url,
    category: row.activity_categories?.name ?? "Plan", categorySlug: row.activity_categories?.slug ?? null,
    startsAt: row.start_time.toISOString(), venue: row.location_text, city: row.city, count, capacity: row.max_participants,
    full: planState(row.status, row.start_time, count, row.max_participants, now) === "full",
    participation: row.creator_id === viewerId ? "Hosting" : row.activity_participants.length ? "Going" : undefined,
  };
}

const discoverBusinessSelect = {
  id: true, title: true, image_url: true, start_time: true, timezone: true, price: true, category_id: true,
  category: { select: { slug: true, name: true } },
  business: { select: { id: true, name: true, city: true, country: true, latitude: true, longitude: true, cover_url: true } },
} satisfies Prisma.business_eventsSelect;

async function discoverBusinessEvents(viewerId: string, filters: DiscoverFilters, now: Date, take: number, bounds?: Viewport) {
  if (!await hasBusinessTables()) return [];
  const city = cityById(filters.city) ?? (bounds ? discoverCities[0] : undefined);
  const time = filters.time || (bounds ? "two" : "");
  const window = time ? discoverDayWindow(now, city?.zone ?? discoverCities[0].zone, time) : null;
  const search = contains(filters.q);
  return prisma.business_events.findMany({
    where: {
      start_time: { gt: now, ...(window && { gte: window.start, lt: window.end }) },
      business: { is: {
        ...publicBusinessWhere(viewerId),
        ...cityCondition(bounds ? city?.id ?? "" : filters.city),
        ...(bounds && { latitude: { gte: bounds.south, lte: bounds.north }, longitude: { gte: bounds.west, lte: bounds.east } }),
      } },
      ...(filters.category && { category: { slug: filters.category } }),
      ...(filters.q && { OR: [
        { title: search }, { description: search }, { business: { is: { OR: [{ name: search }, { address: search }, { city: search }] } } },
        { category: { name: search } },
      ] }),
    },
    select: discoverBusinessSelect,
    orderBy: [{ start_time: "asc" }, { id: "asc" }], take,
  });
}

function businessEventCard(row: Prisma.business_eventsGetPayload<{ select: typeof discoverBusinessSelect }>): DiscoverBusinessEvent {
  return {
    type: "business-event", id: row.id, title: row.title, image: row.image_url ?? row.business.cover_url,
    category: row.category.name, categorySlug: row.category.slug, startsAt: row.start_time.toISOString(),
    businessId: row.business.id, venue: row.business.name, city: row.business.city, timezone: row.timezone, price: row.price,
  };
}

export async function getDiscoverList(viewerId: string, filters: DiscoverFilters) {
  const { tab, page, q } = filters;
  const now = new Date();
  const limit = tab === "all" ? 4 : page * 12;
  const personTerm = peopleSearchTerm(q);
  const canFindPeople = tab === "all" || tab === "people";
  const visiblePerson = { ...availableUserWhere(viewerId), id: { not: viewerId },
    profiles: { is: { profile_visibility: "PUBLIC" as const, ...cityCondition(filters.city) } } };
  const search = contains(q);
  const catalog = await hasNowMode() ? await interestCatalog() : undefined;
  const weightById = catalog && new Map(catalog.map((item) => [item.id, item]));
  const affinity = !q && (tab === "all" || tab === "events")
    ? await import("@/server/personalization").then(({ learnedInterests }) => learnedInterests(viewerId, "organic", now)).catch(() => []) : [];
  const affinityBonus = (slug?: string) => Math.min(6, affinity.find((item) => item.slug === slug)?.score ?? 0);
  const interestIds = q && catalog ? findCatalogMatches(catalog, q).map((item) => item.id) : [];

  const [viewer, matchedPeople, exactPerson, plans, communities, events] = await Promise.all([
    prisma.users.findUnique({ where: { id: viewerId }, select: { ...matchSelect(viewerId),
      follows_follows_follower_idTousers: { select: { following_id: true } },
      follows_follows_following_idTousers: { select: { follower_id: true } },
    } }),
    canFindPeople ? prisma.users.findMany({
      where: {
        ...visiblePerson,
        ...(personTerm.handle && { username: { startsWith: personTerm.literal, mode: "insensitive" as const } }),
        ...(q && !personTerm.handle && { OR: [
          { username: search }, { profiles: { is: { OR: [{ full_name: search }, { bio: search }, { city: search }] } } },
          { user_interests: { some: { interests: { is: { name: search } } } } },
          ...(interestIds.length ? [{ user_interests: { some: { interest_id: { in: interestIds } } } }] : []),
        ] }),
      },
      select: matchSelect(viewerId), take: 96, orderBy: [{ created_at: "desc" }, { id: "asc" }],
    }) : [],
    canFindPeople && personTerm.name ? prisma.users.findFirst({ where: { ...visiblePerson,
      username: { equals: personTerm.name, mode: "insensitive" } }, select: matchSelect(viewerId), orderBy: { username: "asc" } }) : null,
    !personTerm.handle && (tab === "all" || tab === "events") ? prisma.activities.findMany({
      where: discoverPlanWhere(viewerId, filters, now, false, interestIds),
      select: { ...planSelect(viewerId), country: true, category_id: true },
      orderBy: [{ start_time: "asc" }, { id: "asc" }], take: 96,
    }) : [],
    !personTerm.handle && (tab === "all" || tab === "communities") ? prisma.communities.findMany({
      where: {
        ...publicCommunityWhere(viewerId),
        ...cityCondition(filters.city),
        ...(q && { OR: [{ name: search }, { description: search }, { category: search }, { custom_category: search },
          ...(interestIds.length ? [{ community_interests: { some: { interest_id: { in: interestIds } } } }] : [])] }),
      },
      select: {
        id: true, name: true, slug: true, category: true, custom_category: true, city: true, country: true,
        cover_url: true, description: true, community_interests: { select: { interest_id: true } },
        community_vibe_tags: { select: { vibe_tag_id: true } },
        _count: { select: { community_members: true, posts: true } },
      },
      orderBy: [{ created_at: "desc" }, { id: "asc" }], take: 96,
    }) : [],
    !personTerm.handle && (tab === "all" || tab === "events") ? discoverBusinessEvents(viewerId, filters, now, 96) : [],
  ]);

  const people = exactPerson ? [exactPerson, ...matchedPeople.filter(({ id }) => id !== exactPerson.id)] : matchedPeople;
  const interests = new Set(viewer?.user_interests.map(({ interest_id }) => interest_id));
  const vibes = new Set(viewer?.user_vibe_tags.map(({ vibe_tag_id }) => vibe_tag_id));
  const categories = new Set(viewer?.user_activity_preferences.map(({ category_id }) => category_id));
  const matchViewer = viewer && toMatchableUser(viewer);
  function locality(row: { city: string | null; country: string | null }, cityWeight: number, countryWeight: number) {
    return row.city && row.city === viewer?.profiles?.city ? cityWeight
      : row.country && row.country === viewer?.profiles?.country ? countryWeight : 0;
  }

  const states = await getConnectionStates(viewerId, people.map(({ id }) => id));
  const personCards: DiscoverPerson[] = (matchViewer ? people.map((person) => ({
    type: "person" as const, id: person.id, username: person.username, name: person.profiles?.full_name ?? person.username,
    image: person.profiles?.avatar_url ?? null, city: person.profiles?.city ?? null,
    match: calculateUserMatchScore(matchViewer, toMatchableUser(person), weightById).percentage,
    connection: states.get(person.id),
    interests: person.user_interests.filter(({ interest_id }) => interests.has(interest_id)).map(({ interests }) => interests.name).slice(0, 4),
  })) : []).sort((a, b) => handleRank(b.username, personTerm.name) - handleRank(a.username, personTerm.name) || b.match - a.match);

  const dayMs = 86_400_000;
  const planScore = (plan: (typeof plans)[number]) => plan._count.activity_participants * 3
    + Math.max(0, 20 - Math.floor((plan.start_time.getTime() - now.getTime()) / dayMs))
    + (plan.category_id && categories.has(plan.category_id) ? 8 : 0) + locality(plan, 10, 2) + affinityBonus(plan.activity_categories?.slug);
  const titleScore = (title: string) => q && title.toLowerCase().includes(q.toLowerCase()) ? 40 : 0;
  const planCards = [
    ...plans.map((row) => ({ card: planCard(row, viewerId, now), score: planScore(row) + titleScore(row.title) })),
    ...events.map((row) => ({
      card: businessEventCard(row),
      score: titleScore(row.title) + Math.max(0, 20 - Math.floor((row.start_time.getTime() - now.getTime()) / dayMs))
        + (categories.has(row.category_id) ? 8 : 0) + locality(row.business, 10, 2) + affinityBonus(row.category.slug),
    })),
  ].sort((a, b) => b.score - a.score).map(({ card }) => card);

  const communityScore = (row: (typeof communities)[number]) => row._count.community_members + row._count.posts * 1.5
    + row.community_interests.filter(({ interest_id }) => interests.has(interest_id)).length * 8
    + row.community_vibe_tags.filter(({ vibe_tag_id }) => vibes.has(vibe_tag_id)).length * 5 + locality(row, 12, 3);
  const communityCards: DiscoverCommunity[] = communities.sort((a, b) => communityScore(b) - communityScore(a)).map((row) => ({
    type: "community", id: row.id, slug: row.slug, name: row.name, image: row.cover_url, city: row.city,
    category: getCommunityCategoryLabel(row.category, row.custom_category) ?? "Community",
    count: row._count.community_members, description: row.description,
  }));

  return {
    plans: planCards.slice(0, tab === "all" ? 2 : limit),
    people: personCards.slice(0, tab === "all" ? 3 : limit),
    communities: communityCards.slice(0, tab === "all" ? 2 : limit),
    hasMore: page < 4 && Math.max(planCards.length, personCards.length, communityCards.length) > limit,
  };
}

export const mapPlanLimit = 200;

export async function getDiscoverMap(
  viewerId: string, filters: DiscoverFilters, bounds: Viewport, ids: string[] | undefined, now = new Date(),
) {
  const interestIds = !ids && filters.q && await hasNowMode()
    ? findCatalogMatches(await interestCatalog(), filters.q).map((item) => item.id) : [];
  const [rows, events] = await Promise.all([prisma.activities.findMany({
    where: {
      ...discoverPlanWhere(viewerId, { ...filters, q: ids ? "" : filters.q }, now, true, interestIds),
      ...(ids && { id: { in: ids } }),
      activity_public_locations: { is: {
        latitude: { gte: bounds.south, lte: bounds.north },
        longitude: { gte: bounds.west, lte: bounds.east },
      } },
    },
    select: { ...planSelect(viewerId), activity_public_locations: { select: { latitude: true, longitude: true } } },
    orderBy: [{ start_time: "asc" }, { id: "asc" }],
    take: mapPlanLimit + 1,
  }), ids ? [] : discoverBusinessEvents(viewerId, filters, now, mapPlanLimit + 1, bounds)]);
  const candidates = [
    ...rows.flatMap((row) => row.activity_public_locations
      ? [{ ...planCard(row, viewerId, now), point: row.activity_public_locations }] : []),
    ...events.map((row) => ({
      ...businessEventCard(row), point: { latitude: row.business.latitude, longitude: row.business.longitude },
    })),
  ].sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id));
  return { venues: groupMapVenues(candidates.slice(0, mapPlanLimit)), limited: candidates.length > mapPlanLimit };
}
