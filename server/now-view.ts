import "server-only";

import { areaName, cityName, normalizeInterest } from "@/lib/now-mode";
import { prisma } from "@/lib/prisma";
import { businessEventHref } from "@/lib/business";
import { publicBusinessWhere } from "@/server/business";
import { upcomingActivityWhere } from "@/server/content-access";
import { nowGroupAudience } from "@/server/now-access";
import { availabilityCatalog, hasNowMode } from "@/server/now-interests";
import { hasBusinessTables } from "@/server/sprint-five";
import { cityForVenue } from "@/lib/discover";

const offerGroupSelect = {
  id: true, interest: { select: { name: true } }, mode: true, city: true, area: true, setting: true,
  status: true, starts_at: true, ends_at: true, capacity: true, chat_opened_at: true, decision: true,
  _count: { select: { members: { where: { state: "ACCEPTED", user: { is: { status: "ACTIVE" } } } } } },
} as const;

export async function pendingNowInvites(viewer: string, now = new Date()) {
  if (!await hasNowMode()) return [];
  return prisma.now_group_members.findMany({ where: {
    user_id: viewer, state: "INVITED", offered_until: { gt: now },
    user: { is: { status: "ACTIVE", profiles: { isNot: null }, now_availability: { is: { expires_at: { gt: now } } } } },
    group: { is: { status: "RECRUITING", starts_at: { gt: now }, AND: [nowGroupAudience(viewer)] } },
  }, orderBy: [{ group: { starts_at: "asc" } }, { group_id: "asc" }], take: 12,
  select: { offered_until: true, group: { select: offerGroupSelect } } });
}

export async function activeNowUntil(viewer: string) {
  if (!await hasNowMode()) return null;
  const status = await prisma.now_availability.findFirst({ where: { user_id: viewer, expires_at: { gt: new Date() },
    user: { is: { status: "ACTIVE", profiles: { isNot: null } } } }, select: { expires_at: true } });
  return status?.expires_at.toISOString() ?? null;
}

export function nowLocation(city: string, area: string) {
  return [areaName(city, area), cityName(city)].filter(Boolean).join(" · ");
}

export async function readNowAvailability(viewer: string, now = new Date()) {
  const ready = await hasNowMode();
  const availability = ready ? await prisma.now_availability.findUnique({ where: { user_id: viewer }, select: {
    expires_at: true, mode: true, city: true, area: true, travel_km: true, setting: true, free_only: true, use_profile: true, interest_ids: true,
  } }) : null;
  return { ready, availability, active: Boolean(availability && availability.expires_at > now) };
}

export async function loadNowPage(viewer: string, profileCity: string | null) {
  const now = new Date();
  const state = await readNowAvailability(viewer, now);
  const { ready, availability, active } = state;
  const [{ catalog, selected, favorite }, invites, accepted, businessReady] = await Promise.all([
    availabilityCatalog(viewer),
    pendingNowInvites(viewer, now),
    ready ? prisma.now_group_members.findMany({ where: { user_id: viewer, state: "ACCEPTED", group: { is: { ends_at: { gt: now }, status: { in: ["RECRUITING", "CLOSED", "STARTED"] }, AND: [nowGroupAudience(viewer)] } } },
      select: { group: { select: offerGroupSelect } }, orderBy: { group: { starts_at: "asc" } }, take: 12 }) : [],
    hasBusinessTables(),
  ]);
  const city = cityName(availability?.city ?? "") || profileCity;
  const cityWhere = city ? { city: { in: [...(cityForVenue(city, null)?.aliases ?? [city])], mode: "insensitive" as const } } : {};
  const until = active ? availability!.expires_at : new Date(now.getTime() + 86400000);
  const window = { gte: now, lte: until };
  const [plans, events] = await Promise.all([
    prisma.activities.findMany({ where: { ...upcomingActivityWhere(viewer, now), start_time: window, ...cityWhere },
      select: { id: true, title: true, start_time: true, location_text: true, status: true, communities: { select: { name: true } },
        ...(ready && { now_plan_interests: { select: { interest_id: true } } }) }, orderBy: { start_time: "asc" }, take: 36 }),
    businessReady ? prisma.business_events.findMany({ where: { start_time: window, business: { is: { ...publicBusinessWhere(viewer), ...cityWhere } } },
      orderBy: { start_time: "asc" }, take: 12, select: { id: true, title: true, start_time: true, business: { select: { id: true, name: true } } } }) : [],
  ]);
  const interests = new Set([...(active ? availability?.interest_ids ?? [] : []),
    ...(!active || availability?.use_profile ? selected : [])]);
  const selectedCatalog = catalog.filter((item) => interests.has(item.id));
  const byId = new Map(catalog.map((item) => [item.id, item.key]));
  function score(title: string, tags: { interest_id: string }[] = []) {
    const text = ` ${normalizeInterest(title)} `;
    const keys = new Set(tags.map(({ interest_id }) => byId.get(interest_id)));
    const matching = new Map<string, number>();
    for (const item of selectedCatalog) {
      if (keys.has(item.key) || [item.name, ...item.aliases].some((alias) => text.includes(` ${normalizeInterest(alias)} `))) {
        const weight = (item.specific ? 4 : 1) + (favorite.has(item.id) ? 2 : 0);
        matching.set(item.key, Math.max(weight, matching.get(item.key) ?? 0));
      }
    }
    return [...matching.values()].reduce((total, weight) => total + weight, 0);
  }
  const existing = [
    ...plans.map((plan) => ({ id: plan.id, title: plan.title, at: plan.start_time, detail: plan.communities?.name ?? plan.location_text,
      type: plan.communities ? "Community plan" : "Plan", full: plan.status === "FULL", href: `/activity/${plan.id}`,
      score: score(plan.title, plan.now_plan_interests) })),
    ...events.map((event) => ({ id: event.id, title: event.title, at: event.start_time, detail: event.business.name,
      type: "Business event", full: false, href: businessEventHref(event.business.id, event.id), score: score(event.title) })),
  ];
  const soon = [...existing].sort((a, b) => a.at.getTime() - b.at.getTime());
  const suggested = existing.sort((a, b) => b.score - a.score || a.at.getTime() - b.at.getTime());
  const distinct = suggested.slice(0, 6);
  for (const type of ["Plan", "Community plan", "Business event"]) {
    const separate = suggested.find((row) => row.type === type);
    if (separate && !distinct.some((row) => row.type === type)) distinct.push(separate);
  }
  return { ...state, canMatch: selectedCatalog.some((item) => item.specific), catalog, invites, accepted, suggested: distinct, soon: soon.slice(0, 8) };
}
