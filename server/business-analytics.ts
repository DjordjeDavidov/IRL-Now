import "server-only";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { publicBusinessWhere } from "@/server/business";
import { hasBusinessAccessTables, managedBusinessWhere } from "@/server/business-access";
import { issueMeasurement, readMeasurement, viewerMeasurementKey } from "@/server/measurement-tickets";
import { monetizationConfig, utcPeriods } from "@/server/monetization-config";
import { discoveryPreferences } from "@/server/personalization";
import { hasMonetization } from "@/server/monetization-schema";

export type MeasurementEvent = "impression" | "view" | "details" | "directions" | "booking" | "engagement" | "active";
type TargetType = "profile" | "event" | "update" | "active";

export function analyticsTicket(viewer: string | null | undefined, target: string, action: TargetType) {
  return viewer && monetizationConfig.analytics ? issueMeasurement(viewer, target, action) : null;
}

async function validateTarget(viewer: string, target: string, action: TargetType, kind: MeasurementEvent) {
  if (action === "active") return kind === "active" && target === viewer ? { business: null, name: "ACTIVE_USER" } : null;
  const business = { ...publicBusinessWhere(viewer), owner_id: { not: viewer },
    access: { none: { user_id: viewer, accepted_at: { not: null } } } };
  if (action === "profile") {
    if (!["impression", "view", "directions", "engagement"].includes(kind)) return null;
    const entity = await prisma.business_profiles.findFirst({ where: { ...business, id: target }, select: { id: true } });
    return entity ? { business: entity.id, name: kind === "view" ? "PROFILE_VIEW" : kind.toUpperCase() } : null;
  }
  if (action === "event") {
    if (!["impression", "view", "details", "directions", "booking", "engagement"].includes(kind)) return null;
    const event = await prisma.business_events.findFirst({ where: { id: target, business: { is: business } },
      select: { business_id: true, booking_url: true } });
    return event && (kind !== "booking" || event.booking_url) ?
      { business: event.business_id, name: kind === "view" ? "EVENT_VIEW" : kind.toUpperCase() } : null;
  }
  if (action !== "update" || !["impression", "engagement"].includes(kind)) return null;
  const update = await prisma.business_updates.findFirst({ where: { id: target, business: { is: business } }, select: { business_id: true } });
  return update ? { business: update.business_id, name: kind.toUpperCase() } : null;
}

export async function recordBusinessAnalytics(viewer: string, activity: { ticket: string; kind: MeasurementEvent }[], now = new Date()) {
  if (!monetizationConfig.analytics || !await hasMonetization() || (await discoveryPreferences(viewer)).analytics_opt_out) return 0;
  const prepared = await Promise.all(activity.slice(0, 12).map(async ({ ticket, kind }) => {
    const data = readMeasurement(ticket, viewer, now);
    if (!data || data.action === "offer" || data.action === "viewport" ||
      (["impression", "view", "active"].includes(kind) && now.getTime() - data.issued < 1000)) return null;
    const result = await validateTarget(viewer, data.target, data.action, kind);
    if (!result) return null;
    const key = viewerMeasurementKey(viewer, result.business ?? "active-users");
    if (!key) return null;
    // Bucket repeated signals and retries. Reach is distinct over the requested interval.
    const bucket = kind === "active" ? utcPeriods(now).day : new Date(Math.floor(now.getTime() / (5 * 60_000)) * 5 * 60_000);
    return { business_id: result.business, target_id: kind === "active" ? "00000000-0000-4000-8000-000000000001" : data.target, kind: result.name, viewer_key: key, bucket };
  }));
  const events = prepared.filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  if (!events.length) return 0;
  const result = await prisma.business_analytics_events.createMany({ data: events, skipDuplicates: true });
  return result.count;
}

export async function qualifiedDailyUsers(from: Date, to: Date) {
  if (!await hasMonetization()) return [];
  return prisma.business_analytics_events.groupBy({
    by: ["bucket"], where: { kind: "ACTIVE_USER", bucket: { gte: from, lt: to } },
    _count: { _all: true }, orderBy: { bucket: "asc" },
  });
}

export async function pruneBusinessAnalytics(now = new Date()) {
  if (!await hasMonetization()) return 0;
  const limit = new Date(now.getTime() - monetizationConfig.analyticsRetentionDays * 86_400_000);
  const result = await prisma.business_analytics_events.deleteMany({ where: { bucket: { lt: limit } } });
  return result.count;
}

export async function readBusinessInsights(viewer: string, business: string, days: number, now = new Date()) {
  if (!await hasMonetization() || !await prisma.business_profiles.count({
    where: managedBusinessWhere(viewer, await hasBusinessAccessTables(), business),
  })) return null;
  const range = [7, 30, 90].includes(days) ? days : 30;
  const { day } = utcPeriods(now);
  const from = new Date(day.getTime() - (range - 1) * 86_400_000);
  const where: Prisma.business_analytics_eventsWhereInput = { business_id: business, bucket: { gte: from, lte: now } };
  const [totals, points] = await Promise.all([
    prisma.business_analytics_events.groupBy({ by: ["kind"], where, _count: { _all: true } }),
    prisma.$queryRaw<{ day: string; impressions: number; engagement: number; reach: number }[]>`
      SELECT to_char(bucket AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
        COUNT(*) FILTER (WHERE kind = 'IMPRESSION')::integer AS impressions,
        COUNT(*) FILTER (WHERE kind IN ('DETAILS','DIRECTIONS','BOOKING','ENGAGEMENT'))::integer AS engagement,
        COUNT(DISTINCT viewer_key) FILTER (WHERE kind IN ('IMPRESSION','EVENT_VIEW','PROFILE_VIEW'))::integer AS reach
      FROM public.business_analytics_events WHERE business_id = ${business}::uuid AND bucket >= ${from} AND bucket <= ${now}
      GROUP BY 1 ORDER BY 1
    `,
  ]);
  const [reach] = await prisma.$queryRaw<{ count: number }[]>`
    SELECT COUNT(DISTINCT viewer_key)::integer AS count FROM public.business_analytics_events
    WHERE business_id = ${business}::uuid AND bucket >= ${from} AND bucket <= ${now}
      AND kind IN ('IMPRESSION','EVENT_VIEW','PROFILE_VIEW')
  `;
  const count = (kind: string) => totals.find((entry) => entry.kind === kind)?._count._all ?? 0;
  return { range, impressions: count("IMPRESSION"), profileViews: count("PROFILE_VIEW"), eventViews: count("EVENT_VIEW"),
    reach: reach.count, details: count("DETAILS"), directions: count("DIRECTIONS"), booking: count("BOOKING"),
    engagement: count("ENGAGEMENT") + count("DETAILS") + count("DIRECTIONS") + count("BOOKING"), points };
}
