import "server-only";

import type { Prisma } from "@prisma/client";
import { cityForVenue, groupMapVenues, pointInBounds, type Coordinates, type DiscoverCity, type DiscoverFilters, type MapMoment, type Viewport } from "@/lib/discover";
import { validPoint } from "@/lib/location";
import { prisma } from "@/lib/prisma";
import { momentWindowHours } from "@/lib/social-feed";
import { publicBusinessWhere } from "@/server/business";
import { visibleActivityWhere, visiblePostWhere } from "@/server/content-access";
import { verifiedLocation } from "@/server/location-service";
import { activityIdPattern } from "@/server/plan-queries";
import { hasSocialFeed } from "@/server/social-schema";

export function linkableMomentPlan(viewer: string): Prisma.activitiesWhereInput {
  return { AND: [visibleActivityWhere(viewer), { status: { not: "CANCELLED" }, OR: [
    { creator_id: viewer }, { activity_participants: { some: { user_id: viewer } } },
  ] }] };
}

export async function momentPlans(viewer: string, communityId?: string, selected?: string) {
  const where = { AND: [linkableMomentPlan(viewer), ...(communityId ? [{ community_id: communityId }] : [])] };
  const select = { id: true, title: true, start_time: true } as const;
  const [items, exact] = await Promise.all([
    prisma.activities.findMany({ where, orderBy: { start_time: "desc" }, take: 36, select }),
    selected && activityIdPattern.test(selected) ? prisma.activities.findFirst({ where: { ...where, id: selected }, select }) : null,
  ]);
  return exact && !items.some(({ id }) => exact.id === id) ? [exact, ...items] : items;
}

type VenuePoint = { city: string; name: string; latitude: number; longitude: number; provider_id: string; credit: string | null };

export async function confirmedMomentVenue(viewer: string, address: string, receipt: FormDataEntryValue | null, businessId: string): Promise<VenuePoint | null> {
  const choice = verifiedLocation(receipt, viewer, "place");
  let venue: { name: string; address: string; city: string; country: string; point: Coordinates; provider: string; credit: string | null } | null = null;
  if (businessId && activityIdPattern.test(businessId)) {
    const business = await prisma.business_profiles.findFirst({ where: { ...publicBusinessWhere(viewer), id: businessId },
      select: { name: true, address: true, city: true, country: true, latitude: true, longitude: true } });
    if (business) venue = { ...business, point: { latitude: business.latitude, longitude: business.longitude }, provider: `business:${businessId}`, credit: null };
  } else if (choice?.publicVenue && choice.point && choice.providerId) {
    venue = { ...choice, point: choice.point, provider: choice.providerId, credit: choice.credit ?? null };
  }
  if (!venue || venue.address !== address || !validPoint(venue.point)) return null;
  const city = cityForVenue(venue.city, venue.country);
  if (!city || !pointInBounds(venue.point, city.bounds)) return null;
  return { city: city.id, name: venue.name, ...venue.point, provider_id: venue.provider, credit: venue.credit };
}

export function publicMomentWhere(viewer: string): Prisma.postsWhereInput {
  return { AND: [visiblePostWhere(viewer), { post_type: "MOMENT_POST", invite_visibility: "PUBLIC",
    users: { is: { profiles: { is: { profile_visibility: "PUBLIC" } } } },
    reports: { none: { reporter_id: viewer } },
    OR: [{ community_id: null }, { communities: { is: { visibility: "PUBLIC" } } }],
  }, {
    OR: [{ activity_id: null }, { activities: { is: { invite_visibility: "PUBLIC",
      OR: [{ community_id: null }, { communities: { is: { visibility: "PUBLIC" } } }],
    } } }],
  }] };
}

export async function getMapMoments(viewer: string, city: DiscoverCity, filters: DiscoverFilters, bounds: Viewport, now = new Date()) {
  if (!await hasSocialFeed()) return { venues: [], limited: false, unavailable: true };
  const horizon = momentWindowHours(process.env.IRL_MOMENTS_MAP_HOURS) * 3_600_000;
  const search = { contains: filters.q, mode: "insensitive" as const };
  const rows = await prisma.moment_venues.findMany({ where: {
    city: city.id,
    latitude: { gte: bounds.south, lte: bounds.north },
    longitude: { gte: bounds.west, lte: bounds.east },
    ...(filters.category && { category: { is: { slug: filters.category } } }),
    post: { is: { AND: [publicMomentWhere(viewer), { image_url: { not: null }, created_at: { gt: new Date(now.getTime() - horizon), lte: now },
      ...(filters.q && { OR: [{ content: search }, { location_text: search }, { moment_venue: { is: { name: search } } }] }),
    }] } },
  }, select: { post_id: true, name: true, latitude: true, longitude: true, category: { select: { name: true, slug: true } },
    provider_id: true, post: { select: { created_at: true, content: true, location_text: true } },
  }, orderBy: [{ post: { created_at: "desc" } }, { post_id: "asc" }], take: 201 });
  const businessIds = rows.flatMap(({ provider_id }) => provider_id.startsWith("business:") && activityIdPattern.test(provider_id.slice(9)) ? [provider_id.slice(9)] : []);
  const businesses = businessIds.length ? await prisma.business_profiles.findMany({ where: { ...publicBusinessWhere(viewer), id: { in: businessIds } },
    select: { id: true, latitude: true, longitude: true, address: true } }) : [];
  const checked = new Map(businesses.map((business) => [`business:${business.id}`, business]));
  const items: MapMoment[] = rows.slice(0, 200).filter((row) => {
    if (!row.provider_id.startsWith("business:")) return true;
    const venue = checked.get(row.provider_id);
    return venue?.address === row.post.location_text && venue.latitude === row.latitude && venue.longitude === row.longitude;
  }).map((row) => ({
    type: "moment", id: row.post_id, title: row.post.content.slice(0, 140) || `Moment at ${row.name}`, image: `/api/posts/${row.post_id}/image`,
    category: row.category?.name ?? "Moment", categorySlug: row.category?.slug ?? null, city: city.name, venue: row.name,
    point: { longitude: row.longitude, latitude: row.latitude }, publishedAt: row.post.created_at.toISOString(),
    expiresAt: new Date(row.post.created_at.getTime() + horizon).toISOString(),
  }));
  return { venues: groupMapVenues(items), limited: rows.length > 200 };
}

export async function editableMoment(viewer: string, id: string) {
  if (!activityIdPattern.test(id) || !await hasSocialFeed()) return null;
  return prisma.posts.findFirst({ where: visiblePostWhere(viewer, { id, author_id: viewer, post_type: "MOMENT_POST" }),
    select: { id: true, content: true, location_text: true, starts_at: true, activity_id: true, image_url: true,
      invite_visibility: true, communities: { select: { id: true, name: true, slug: true, visibility: true } },
      moment_venue: { select: { category_id: true } } } });
}
