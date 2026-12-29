import "server-only";

import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { cityForVenue } from "@/lib/discover";
import { hasBusinessAccessTables, managedBusinessWhere, withinBusiness } from "@/server/business-access";
import { publicBusinessWhere } from "@/server/business";
import { getMembership } from "@/server/membership";
import { issueMeasurement, readMeasurement, viewerMeasurementKey } from "@/server/measurement-tickets";
import { monetizationConfig, utcPeriods } from "@/server/monetization-config";
import { hasMonetization } from "@/server/monetization-schema";
import { discoveryPreferences, learnedInterests, safeInterest } from "@/server/personalization";

const config = monetizationConfig.promotion;
type Db = Prisma.TransactionClient;
type Campaign = Prisma.promotion_campaignsGetPayload<object>;
type Objective = "REACH" | "DETAILS" | "VISIT";
type TargetKind = "EVENT" | "UPDATE";
const sponsoredDays = 86_400_000;

export type PromotionDraft = {
  targetKind: TargetKind; targetId: string; objective: Objective; category: string;
  region: boolean; start: Date; end: Date; dailyMinor: number; totalMinor: number;
};

export function parseCampaignDay(raw: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const date = new Date(raw + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === raw ? date : null;
}

export function campaignState(campaign: { state: string; ends_at: Date }, now = new Date()) {
  return ["PENDING_REVIEW","APPROVED","ACTIVE","PAUSED"].includes(campaign.state) && campaign.ends_at <= now ? "EXPIRED" : campaign.state;
}

export function campaignTransition(state: string, action: string) {
  if (action === "submit" && state === "DRAFT") return "PENDING_REVIEW";
  if (action === "activate" && (state === "APPROVED" || state === "PAUSED")) return "ACTIVE";
  if (action === "pause" && state === "ACTIVE") return "PAUSED";
  if (action === "cancel" && ["DRAFT", "PENDING_REVIEW", "APPROVED", "ACTIVE", "PAUSED"].includes(state)) return "CANCELLED";
  return null;
}

async function targetFor(db: Db, business: string, kind: string, id: string, now: Date, viewer?: string) {
  const visibility = publicBusinessWhere(viewer);
  if (kind === "EVENT") {
    const event = await db.business_events.findFirst({ where: { id, business_id: business, start_time: { gt: now },
      business: { is: visibility } }, select: { title: true, start_time: true, image_url: true, category: { select: { slug: true } },
      destination_approval: { select: { region: true } },
      business: { select: { name: true, city: true, country: true, cover_url: true } } } });
    return event && { title: event.title, category: event.category.slug, region: event.destination_approval?.region,
      endLimit: event.start_time, ...event.business, image: event.image_url ?? event.business.cover_url,
      href: `/business/${business}/events/${id}` };
  }
  if (kind !== "UPDATE") return null;
  const update = await db.business_updates.findFirst({ where: { id, business_id: business, business: { is: visibility } },
    select: { content: true, image_path: true, business: { select: { name: true, city: true, country: true, cover_url: true } } } });
  return update && { title: update.content.slice(0, 140) || "Business update", category: null, region: null, endLimit: null,
    ...update.business, image: update.image_path ? `/api/business/updates/${id}/image` : update.business.cover_url,
    href: `/business/${business}#update-${id}` };
}

export async function createCampaign(actor: string, business: string, input: PromotionDraft, now = new Date()) {
  if (!monetizationConfig.sandbox || !await hasMonetization() || !safeInterest(input.category)) return null;
  const period = input.end.getTime() - input.start.getTime();
  if (!(period > 0 && period <= 31 * sponsoredDays && input.end > now && input.start >= utcPeriods(now).day) ||
    !Number.isInteger(input.dailyMinor) || !Number.isInteger(input.totalMinor) || input.dailyMinor < config.minimum ||
    input.totalMinor < input.dailyMinor || input.totalMinor > config.maximum) return null;
  const roles = await hasBusinessAccessTables();
  return withinBusiness(business, async (tx) => {
    if (!await tx.business_profiles.count({ where: managedBusinessWhere(actor, roles, business) })) return null;
    const target = await targetFor(tx, business, input.targetKind, input.targetId, now);
    if (!target || (target.category && input.category !== target.category) ||
      (input.region && (!target.region || input.targetKind !== "EVENT")) ||
      (target.endLimit && input.start >= target.endLimit)) return null;
    const area = input.region ? target.region : cityForVenue(target.city, target.country)?.id;
    if (!area) return null;
    return tx.promotion_campaigns.create({ data: {
      business_id: business, target_id: input.targetId, target_kind: input.targetKind,
      category: input.category, objective: input.objective, area, wider_region: input.region,
      starts_at: input.start, ends_at: input.end, daily_minor: input.dailyMinor, total_minor: input.totalMinor,
      cpm_minor: config.cpmMinor, currency: "EUR", pricing_version: monetizationConfig.version,
    }, select: { id: true } });
  });
}

export async function changeCampaign(actor: string, business: string, id: string, action: string, now = new Date()) {
  if (!monetizationConfig.sandbox || !await hasMonetization()) return false;
  const roles = await hasBusinessAccessTables();
  return withinBusiness(business, async (tx) => {
    if (!await tx.business_profiles.count({ where: managedBusinessWhere(actor, roles, business) })) return false;
    await lockCampaign(tx, id);
    const row = await tx.promotion_campaigns.findFirst({ where: { id, business_id: business } });
    if (!row) return false;
    const next = campaignTransition(campaignState(row, now), action);
    if (!next || (action === "activate" && (!monetizationConfig.promotions ||
      !await targetFor(tx, business, row.target_kind, row.target_id, now)))) return false;
    await tx.promotion_campaigns.update({ where: { id }, data: { state: next } });
    return true;
  });
}

async function lockCampaign(db: Db, id: string) {
  await db.$queryRaw`SELECT id FROM public.promotion_campaigns WHERE id = ${id}::uuid FOR UPDATE`;
}

export async function reviewCampaign(reviewer: string, id: string, approve: boolean, reason: string, now = new Date()) {
  if (!monetizationConfig.sandbox || !await hasMonetization()) return false;
  if (!reason.trim() || reason.length > 240) return false;
  return prisma.$transaction(async (tx) => {
    await lockCampaign(tx, id);
    const campaign = await tx.promotion_campaigns.findUnique({ where: { id }, include: {
      business: { select: { owner_id: true, access: { where: { user_id: reviewer, accepted_at: { not: null } }, select: { user_id: true } } } },
    } });
    if (!campaign || campaign.business.owner_id === reviewer || campaign.business.access.length ||
      campaignState(campaign, now) !== "PENDING_REVIEW" ||
      !await tx.users.count({ where: { id: reviewer, status: "ACTIVE", role: "ADMIN" } })) return false;
    const target = await targetFor(tx, campaign.business_id, campaign.target_kind, campaign.target_id, now);
    if (approve && (!target || !safeInterest(campaign.category) || (campaign.wider_region && campaign.area !== target.region))) return false;
    const state = approve ? "APPROVED" : "REJECTED";
    await tx.promotion_reviews.create({ data: { campaign_id: id, reviewer_id: reviewer, decision: state, reason } });
    await tx.promotion_campaigns.update({ where: { id }, data: { state } });
    return true;
  });
}

export async function reportPromotion(actor: string, raw: string, report: boolean) {
  if (!monetizationConfig.promotions || !await hasMonetization()) return false;
  const offer = readMeasurement(raw, actor);
  if (!offer || offer.action !== "offer") return false;
  await prisma.promotion_feedback.upsert({ where: { campaign_id_account_id: { campaign_id: offer.target, account_id: actor } },
    create: { campaign_id: offer.target, account_id: actor, kind: report ? "REPORT" : "HIDE" }, update: report ? { kind: "REPORT" } : {} });
  return true;
}

async function attendee(db: Db, viewer: string, now: Date) {
  const [row, membership, choices] = await Promise.all([
    db.users.findFirst({ where: { id: viewer, status: "ACTIVE", profiles: { isNot: null }, onboarding_states: { age_confirmed_at: { not: null } } },
      select: { profiles: { select: { city: true, country: true } } } }),
    getMembership(viewer, db, now),
    discoveryPreferences(viewer),
  ]);
  if (membership.premium || !row?.profiles) return null;
  const { city, country } = row.profiles;
  const local = cityForVenue(city, country);
  if (!local) return null;
  const explicit = choices.personalized_ads ? await db.user_interests.findMany({ where: { user_id: viewer },
    select: { interests: { select: { slug: true } } } }) : [];
  const learned = choices.personalized_ads ? await learnedInterests(viewer, "ads", now) : [];
  const relevance = new Map(learned.map(({ slug, score }) => [slug, Math.min(5, score)]));
  for (const { interests } of explicit) if (safeInterest(interests.slug)) relevance.set(interests.slug, 8);
  // The feed supports contextual campaigns only for a city and a relevant category.
  const followed = choices.personalized_ads ? await db.user_activity_preferences.findMany({ where: { user_id: viewer },
    select: { activity_categories: { select: { slug: true } } } }) : [];
  for (const { activity_categories: category } of followed) {
    if (safeInterest(category.slug) && !relevance.has(category.slug)) relevance.set(category.slug, 6);
  }
  return { city: local.id, region: choices.destination_events ? "Serbia" : null, relevance };
}

type Viewer = NonNullable<Awaited<ReturnType<typeof attendee>>>;

async function eligibleTarget(db: Db, campaign: Campaign, viewer: string, preference: Viewer, now: Date) {
  if (!safeInterest(campaign.category) || campaign.state !== "ACTIVE" || campaign.starts_at > now || campaign.ends_at <= now ||
    (campaign.wider_region ? campaign.area !== preference.region : campaign.area !== preference.city) ||
    !preference.relevance.has(campaign.category)) return null;
  const business = await db.business_profiles.findFirst({ where: { id: campaign.business_id, ...publicBusinessWhere(viewer),
    owner_id: { not: viewer }, access: { none: { user_id: viewer, accepted_at: { not: null } } } }, select: { id: true } });
  if (!business || await db.promotion_feedback.count({ where: { campaign_id: campaign.id, account_id: viewer } })) return null;
  const target = await targetFor(db, business.id, campaign.target_kind, campaign.target_id, now, viewer);
  if (!target || (target.category && target.category !== campaign.category) ||
    (campaign.wider_region ? target.region !== campaign.area : cityForVenue(target.city, target.country)?.id !== campaign.area)) return null;
  return target;
}

export function impressionSpend(cpm: number, existing: number, today: number, daily: number, total: number) {
  if ((existing + 1) * cpm > total * 1000 || (today + 1) * cpm > daily * 1000) return null;
  return Math.floor((existing + 1) * cpm / 1000) - Math.floor(existing * cpm / 1000);
}

export async function expireSandboxCampaigns(now = new Date()) {
  if (!monetizationConfig.sandbox || !await hasMonetization()) return 0;
  const updated = await prisma.promotion_campaigns.updateMany({ where: {
    state: { in: ["PENDING_REVIEW", "APPROVED", "ACTIVE", "PAUSED"] }, ends_at: { lte: now },
  }, data: { state: "EXPIRED" } });
  return updated.count;
}

export function promotionSlots(organic: number) { return Math.floor(organic / config.organicSpacing); }

async function impressionCounts(db: Db, campaign: string, key: string, day: Date) {
  const [row] = await db.$queryRaw<{ total: number; daily: number; viewed: number }[]>`
    SELECT COUNT(*)::integer AS total, COUNT(*) FILTER (WHERE day = ${day}::date)::integer AS daily,
      COUNT(*) FILTER (WHERE day = ${day}::date AND viewer_key = ${key})::integer AS viewed
    FROM public.promotion_ledger WHERE campaign_id = ${campaign}::uuid AND kind = 'IMPRESSION'
  `;
  return row;
}

export async function feedPromotions(viewer: string, organic: number, now = new Date()) {
  if (!promotionSlots(organic) || !monetizationConfig.promotions || !await hasMonetization()) return [];
  const preference = await attendee(prisma, viewer, now);
  // Keep sandbox delivery opt-in and skip inventory when the viewer has no relevant category.
  if (!preference?.relevance.size) return [];
  const rows = await prisma.promotion_campaigns.findMany({ where: { state: "ACTIVE", starts_at: { lte: now }, ends_at: { gt: now },
    area: { in: [preference.city, ...(preference.region ? [preference.region] : [])] },
    category: { in: [...preference.relevance.keys()] },
  }, orderBy: { created_at: "desc" }, take: 30 });
  const day = utcPeriods(now).day;
  const key = viewerMeasurementKey(viewer, day.toISOString());
  if (!key) return [];
  const results = [];
  for (const campaign of rows.sort((a, b) => (preference.relevance.get(b.category) ?? 0) - (preference.relevance.get(a.category) ?? 0))) {
    const target = await eligibleTarget(prisma, campaign, viewer, preference, now);
    if (!target) continue;
    const counts = await impressionCounts(prisma, campaign.id, key, day);
    if (counts.viewed >= config.frequency || impressionSpend(campaign.cpm_minor, counts.total, counts.daily,
      campaign.daily_minor, campaign.total_minor) === null) continue;
    const ticket = issueMeasurement(viewer, campaign.id, "offer", now);
    if (!ticket) break;
    results.push({ id: campaign.id, business: target.name, title: target.title, image: target.image, href: target.href, ticket });
    if (results.length >= promotionSlots(organic)) break;
  }
  return results;
}

export async function beginPromotionViewport(viewer: string, raw: string, now = new Date()) {
  if (!monetizationConfig.promotions || !await hasMonetization()) return null;
  const offer = readMeasurement(raw, viewer, now);
  if (!offer || offer.action !== "offer") return null;
  const [campaign, preference] = await Promise.all([
    prisma.promotion_campaigns.findUnique({ where: { id: offer.target } }), attendee(prisma, viewer, now),
  ]);
  if (!campaign || !preference || !await eligibleTarget(prisma, campaign, viewer, preference, now)) return null;
  return issueMeasurement(viewer, campaign.id, "viewport", now, offer.id);
}

export async function billSandboxImpression(viewer: string, raw: string, now = new Date()) {
  if (!monetizationConfig.promotions || !await hasMonetization()) return false;
  const ticket = readMeasurement(raw, viewer, now);
  if (!ticket || ticket.action !== "viewport" || now.getTime() - ticket.issued < 1000) return false;
  const { day } = utcPeriods(now);
  const key = viewerMeasurementKey(viewer, day.toISOString());
  if (!key) return false;
  return prisma.$transaction(async (tx) => {
    await lockCampaign(tx, ticket.target);
    const campaign = await tx.promotion_campaigns.findUnique({ where: { id: ticket.target } });
    if (!campaign || await tx.promotion_ledger.count({ where: { id: ticket.id } })) return false;
    const preference = await attendee(tx, viewer, now);
    if (!preference || !await eligibleTarget(tx, campaign, viewer, preference, now)) return false;
    const counts = await impressionCounts(tx, campaign.id, key, day);
    if (counts.viewed >= config.frequency) return false;
    const amount = impressionSpend(campaign.cpm_minor, counts.total, counts.daily, campaign.daily_minor, campaign.total_minor);
    if (amount === null) return false;
    await tx.promotion_ledger.create({ data: { id: ticket.id, campaign_id: campaign.id,
      viewer_key: key, day, kind: "IMPRESSION", amount_minor: amount } });
    return true;
  }, { timeout: 12_000 });
}

export async function recordPromotionClick(viewer: string, raw: string, now = new Date()) {
  if (!monetizationConfig.promotions || !await hasMonetization()) return false;
  const offer = readMeasurement(raw, viewer, now);
  if (!offer || offer.action !== "offer") return false;
  const { day } = utcPeriods(now);
  const key = viewerMeasurementKey(viewer, day.toISOString());
  if (!key) return false;
  return prisma.$transaction(async (tx) => {
    await lockCampaign(tx, offer.target);
    const campaign = await tx.promotion_campaigns.findUnique({ where: { id: offer.target } });
    if (!campaign || (await tx.promotion_ledger.count({ where: { campaign_id: offer.target, day, viewer_key: key, kind: "CLICK" } })) > 0) return false;
    const preference = await attendee(tx, viewer, now);
    if (!preference || !await eligibleTarget(tx, campaign, viewer, preference, now)) return false;
    await tx.promotion_ledger.create({ data: { id: randomUUID(), campaign_id: offer.target, viewer_key: key, day, kind: "CLICK", amount_minor: 0 } });
    return true;
  }, { timeout: 12_000 });
}

export async function promotionCredit(reviewer: string, id: string, minor: number, record: string, now = new Date()) {
  if (!monetizationConfig.sandbox || !Number.isInteger(minor) || minor <= 0 || !await hasMonetization()) return false;
  return prisma.$transaction(async (tx) => {
    await lockCampaign(tx, id);
    const campaign = await tx.promotion_campaigns.findUnique({ where: { id } });
    if (!campaign || !["CANCELLED", "EXPIRED"].includes(campaignState(campaign, now)) ||
      !await tx.users.count({ where: { id: reviewer, status: "ACTIVE", role: "ADMIN" } })) return false;
    const rows = await tx.promotion_ledger.groupBy({ by: ["kind"], where: { campaign_id: id }, _sum: { amount_minor: true } });
    const net = (rows.find(({ kind }) => kind === "IMPRESSION")?._sum.amount_minor ?? 0)
      - (rows.find(({ kind }) => kind === "CREDIT")?._sum.amount_minor ?? 0);
    if (minor > net) return false;
    const inserted = await tx.promotion_ledger.createMany({ data: { id: record, campaign_id: id, viewer_key: "",
      kind: "CREDIT", day: utcPeriods(now).day, amount_minor: minor }, skipDuplicates: true });
    if (inserted.count) await tx.promotion_reviews.create({ data: { id: randomUUID(), campaign_id: id, reviewer_id: reviewer,
      decision: "CREDIT", reason: `${minor} EUR minor units, ledger entry ${record}` } });
    return inserted.count === 1;
  });
}

export async function campaignWorkspace(actor: string, business: string, now = new Date()) {
  if (!await hasMonetization() || !await prisma.business_profiles.count({ where: managedBusinessWhere(actor, await hasBusinessAccessTables(), business) })) return null;
  const [campaigns, events, updates] = await Promise.all([
    prisma.promotion_campaigns.findMany({ where: { business_id: business }, orderBy: { created_at: "desc" }, take: 40 }),
    prisma.business_events.findMany({ where: { business_id: business, start_time: { gt: now } },
      select: { id: true, title: true, category: { select: { slug: true } }, destination_approval: { select: { region: true } } }, orderBy: { start_time: "asc" }, take: 30 }),
    prisma.business_updates.findMany({ where: { business_id: business }, select: { id: true, content: true }, orderBy: { created_at: "desc" }, take: 30 }),
  ]);
  const ledger = await prisma.promotion_ledger.groupBy({ by: ["campaign_id", "kind"], where: { campaign_id: { in: campaigns.map(({ id }) => id) } },
    _count: { _all: true }, _sum: { amount_minor: true } });
  const performance = campaigns.map((campaign) => {
    const entries = ledger.filter(({ campaign_id }) => campaign_id === campaign.id);
    const views = entries.find(({ kind }) => kind === "IMPRESSION");
    const credits = entries.find(({ kind }) => kind === "CREDIT")?._sum.amount_minor ?? 0;
    const spent = views?._sum.amount_minor ?? 0;
    return { ...campaign, state: campaignState(campaign, now), views: views?._count._all ?? 0,
      clicks: entries.find(({ kind }) => kind === "CLICK")?._count._all ?? 0, spent, credits,
      unused: campaign.total_minor - spent };
  });
  return { campaigns: performance, events: events.filter(({ category }) => safeInterest(category.slug)), updates };
}
