import "server-only";

import { prisma } from "@/lib/prisma";
import { cityById, discoverCities, discoverDayWindow, type DiscoverFilters } from "@/lib/discover";
import { publicBusinessEventSelect, publicBusinessWhere } from "@/server/business";
import { hasMonetization } from "@/server/monetization-schema";
import { discoveryPreferences, learnedInterests, safeInterest } from "@/server/personalization";

const region = "Serbia";
const localCountries = ["Serbia", "Srbija", "Srbija (Serbia)", "Србија", "RS"];

export async function reviewDestinationEvent(reviewer: string, event: string, approve: boolean) {
  if (!await hasMonetization()) return false;
  return prisma.$transaction(async (tx) => {
    const admin = await tx.users.count({ where: { id: reviewer, role: "ADMIN", status: "ACTIVE" } });
    const target = await tx.business_events.findFirst({ where: { id: event, start_time: { gt: new Date() },
      business: { owner_id: { not: reviewer }, owner: { status: "ACTIVE" }, country: { in: localCountries, mode: "insensitive" },
        access: { none: { user_id: reviewer, accepted_at: { not: null } } } } }, select: { id: true } });
    if (!admin || !target) return false;
    if (!approve) await tx.destination_event_approvals.deleteMany({ where: { event_id: event } });
    else await tx.destination_event_approvals.upsert({ where: { event_id: event }, create: { event_id: event, region, approved_by: reviewer },
      update: { region, approved_by: reviewer, approved_at: new Date() } });
    return true;
  });
}

export async function destinationEvents(viewer: string, country: string | null, filters: DiscoverFilters, now = new Date()) {
  if (filters.view !== "list" || !["events", "all"].includes(filters.tab) || !country ||
    !localCountries.some((item) => item.toLowerCase() === country.toLowerCase()) ||
    !await hasMonetization() || !(await discoveryPreferences(viewer)).destination_events) return [];
  const [explicit, learned, categories] = await Promise.all([
    prisma.user_interests.findMany({ where: { user_id: viewer }, select: { interests: { select: { slug: true } } } }),
    learnedInterests(viewer, "organic", now),
    prisma.user_activity_preferences.findMany({ where: { user_id: viewer }, select: { activity_categories: { select: { slug: true } } } }),
  ]);
  const relevant = new Set([...explicit.map(({ interests }) => interests.slug), ...learned.map(({ slug }) => slug),
    ...categories.map(({ activity_categories }) => activity_categories.slug)].filter(safeInterest));
  if (filters.category && !relevant.has(filters.category)) return [];
  if (!relevant.size) return [];
  const window = filters.time ? discoverDayWindow(now, (cityById(filters.city) ?? discoverCities[0]).zone, filters.time) : null;
  const matches = filters.q ? { contains: filters.q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const } : undefined;
  return prisma.business_events.findMany({
    where: {
      destination_approval: { is: { region } },
      business: { is: { ...publicBusinessWhere(viewer), country: { in: localCountries, mode: "insensitive" } } },
      start_time: { gt: now, gte: window?.start, lt: window?.end ?? new Date(now.getTime() + 45 * 86_400_000) },
      category: { slug: { in: filters.category ? [filters.category] : [...relevant] } },
      ...(matches && { OR: [{ title: matches }, { description: matches }, { category: { name: matches } }] }),
    }, orderBy: [{ start_time: "asc" }, { id: "asc" }], take: 5, select: publicBusinessEventSelect,
  });
}
