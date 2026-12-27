import "server-only";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hasBusinessAccessTables, managedBusinessWhere } from "@/server/business-access";
import { availableUserWhere } from "@/server/content-access";
import { hasBusinessTables } from "@/server/sprint-five";

export function publicBusinessWhere(viewerId?: string): Prisma.business_profilesWhereInput {
  return { owner: { is: viewerId ? availableUserWhere(viewerId) : { status: "ACTIVE" } } };
}

const publicBusinessSelect = {
  id: true, name: true, category: true, description: true, logo_url: true, cover_url: true,
  address: true, city: true, country: true, latitude: true, longitude: true, website_url: true, public_contact: true,
} satisfies Prisma.business_profilesSelect;

export const publicBusinessEventSelect = {
  id: true, title: true, description: true, image_url: true, start_time: true, timezone: true, price: true, booking_url: true,
  category: { select: { id: true, name: true, slug: true } },
  business: { select: publicBusinessSelect },
} satisfies Prisma.business_eventsSelect;

export async function findPublicBusiness(id: string, viewerId?: string) {
  if (!await hasBusinessTables()) return null;
  return prisma.business_profiles.findFirst({
    where: { id, ...publicBusinessWhere(viewerId) },
    select: {
      ...publicBusinessSelect,
      events: {
        where: { start_time: { gt: new Date() } },
        select: publicBusinessEventSelect,
        orderBy: [{ start_time: "asc" }, { id: "asc" }], take: 36,
      },
    },
  });
}

export async function findPublicBusinessEvent(id: string, viewerId?: string, businessId?: string) {
  if (!await hasBusinessTables()) return null;
  return prisma.business_events.findFirst({
    where: { id, ...(businessId && { business_id: businessId }), business: { is: publicBusinessWhere(viewerId) } },
    select: publicBusinessEventSelect,
  });
}

export async function findPublicBusinessVenue(id: string, viewerId: string) {
  if (!await hasBusinessTables()) return null;
  return prisma.business_profiles.findFirst({
    where: { id, ...publicBusinessWhere(viewerId) }, select: { id: true, name: true, address: true, city: true, country: true },
  });
}

export async function findPlanBusinessLink(activityId: string, viewerId: string) {
  if (!await hasBusinessTables()) return null;
  const visibility = publicBusinessWhere(viewerId);
  return prisma.activity_business_links.findFirst({
    where: { activity_id: activityId, OR: [
      { event: { is: { business: { is: visibility } } } },
      { business: { is: visibility } },
    ] },
    select: { event: { select: { id: true, title: true, business_id: true } }, business: { select: { id: true, name: true } } },
  });
}

export async function findManagedBusiness(viewerId: string, id: string) {
  if (!await hasBusinessTables()) return null;
  return prisma.business_profiles.findFirst({
    where: managedBusinessWhere(viewerId, await hasBusinessAccessTables(), id),
    select: {
      ...publicBusinessSelect,
      owner_id: true,
      events: {
        select: { id: true, title: true, start_time: true, timezone: true },
        orderBy: [{ start_time: "asc" }, { id: "asc" }],
      },
    },
  });
}

export async function findManagedBusinessEvent(viewerId: string, businessId: string, eventId: string) {
  if (!await hasBusinessTables()) return null;
  return prisma.business_events.findFirst({
    where: { id: eventId, business: { is: managedBusinessWhere(viewerId, await hasBusinessAccessTables(), businessId) } },
    select: publicBusinessEventSelect,
  });
}
