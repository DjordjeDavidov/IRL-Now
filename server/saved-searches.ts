import "server-only";

import { readDiscoverFilters } from "@/lib/discover";
import { prisma } from "@/lib/prisma";
import { discoverPlanWhere } from "@/server/discover";
import { getMembership } from "@/server/membership";
import { hasMonetization } from "@/server/monetization-schema";

export async function savedSearches(account: string) {
  if (!await hasMonetization()) return [];
  return prisma.saved_discover_searches.findMany({
    where: { account_id: account }, orderBy: { created_at: "desc" }, take: 30,
    select: { id: true, query: true, city: true, category: true, time: true, alerts: true },
  });
}

export function savedSearchUrl(search: { query: string; city: string; category: string; time: string }) {
  const params = new URLSearchParams({ tab: "events" });
  if (search.query) params.set("q", search.query);
  if (search.city) params.set("city", search.city);
  if (search.category) params.set("category", search.category);
  if (search.time) params.set("time", search.time);
  return "/explore?" + params.toString();
}

export async function storeSavedSearch(account: string, input: URLSearchParams, alerts: boolean) {
  if (!await hasMonetization() || !(await getMembership(account)).premium) return false;
  const terms = readDiscoverFilters(input);
  if ((!terms.q && !terms.city && !terms.category && !terms.time) || terms.q.length > 120) return false;
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"saved-searches:" + account}))`;
    const key = { account_id: account, query: terms.q, city: terms.city, category: terms.category, time: terms.time };
    const found = await tx.saved_discover_searches.findUnique({ where: { account_id_query_city_category_time: key }, select: { id: true } });
    if (!found && await tx.saved_discover_searches.count({ where: { account_id: account } }) >= 30) return false;
    await tx.saved_discover_searches.upsert({ where: { account_id_query_city_category_time: key },
      create: { ...key, alerts }, update: { alerts } });
    return true;
  });
}

export async function reconcileSavedSearches(now = new Date(), after?: string) {
  if (!await hasMonetization()) return { checked: 0, sent: 0, next: null };
  const searches = await prisma.saved_discover_searches.findMany({
    where: { alerts: true, ...(after && { id: { gt: after } }), account: { status: "ACTIVE",
      membership_grants: { some: { starts_at: { lte: now }, ends_at: { gt: now }, state: { in: ["ACTIVE", "CANCELLING"] } } } } },
    orderBy: { id: "asc" }, take: 60,
  });
  let sent = 0;
  for (const search of searches) {
    const filters = readDiscoverFilters(new URLSearchParams({ q: search.query, city: search.city, category: search.category, time: search.time }));
    const where = discoverPlanWhere(search.account_id, filters, now);
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM public.saved_discover_searches WHERE id = ${search.id}::uuid FOR UPDATE`;
      if (!await tx.saved_discover_searches.count({ where: { id: search.id, alerts: true,
        account: { status: "ACTIVE", membership_grants: { some: { starts_at: { lte: now }, ends_at: { gt: now },
          state: { in: ["ACTIVE", "CANCELLING"] } } } } } })) return;
      const plans = await tx.activities.findMany({ where: { AND: [where, {
        created_at: { gt: search.created_at, gte: new Date(now.getTime() - 7 * 86_400_000) },
        creator_id: { not: search.account_id }, saved_search_deliveries: { none: { search_id: search.id } },
      }] }, select: { id: true }, take: 6, orderBy: { created_at: "asc" } });
      for (const plan of plans) {
        const inserted = await tx.saved_search_deliveries.createMany({
          data: { search_id: search.id, activity_id: plan.id }, skipDuplicates: true,
        });
        if (inserted.count) {
          await tx.notifications.create({ data: { user_id: search.account_id, type: "SAVED_SEARCH_MATCH",
            title: "New plan for your saved search", body: "A new plan matches your saved search.", related_activity_id: plan.id } });
          sent += 1;
        }
      }
    });
  }
  return { checked: searches.length, sent, next: searches.length === 60 ? searches.at(-1)?.id : null };
}
