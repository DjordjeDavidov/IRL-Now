import "server-only";

import { prisma } from "@/lib/prisma";
import { visibleActivityWhere, visiblePostWhere } from "@/server/content-access";
import { hasNowMode } from "@/server/now-interests";
import { hasMonetization } from "@/server/monetization-schema";

const day = 86_400_000;
const feedbackDays = 21;
const eligible = new Set([
  "karting", "gaming", "video-games", "esports", "board-games", "chess", "photography", "hiking", "running", "cycling",
  "basketball", "tennis", "football", "volleyball", "sports", "food", "cooking", "coffee", "bowling", "movies", "cinema",
  "music", "live-music", "art", "theater", "theatre", "festivals", "language-exchange", "travel", "outdoors",
]);
export function safeInterest(slug: string) { return eligible.has(slug); }

export async function discoveryPreferences(account: string) {
  const defaults = { organic_affinities: true, personalized_ads: false, analytics_opt_out: false, destination_events: false, reset_at: null as Date | null };
  if (!await hasMonetization()) return defaults;
  return (await prisma.discovery_preferences.findUnique({ where: { account_id: account },
    select: { organic_affinities: true, personalized_ads: true, analytics_opt_out: true, destination_events: true, reset_at: true } })) ?? defaults;
}

type Signal = { key: string; date: Date; weight: number; activity: {
  activity_categories: { slug: string } | null; now_plan_interests?: { interest_id: string }[];
} };

export function affinityScores(signals: Signal[], catalog: { id: string; slug: string; name: string }[], now: Date) {
  const allowed = new Map(catalog.filter(({ slug }) => safeInterest(slug)).map((item) => [item.id, item]));
  const bySlug = new Map([...allowed.values()].map((item) => [item.slug, item]));
  const evidence = new Map<string, Map<string, number>>();
  for (const signal of signals) {
    const category = bySlug.get(signal.activity.activity_categories?.slug ?? "");
    const interestIds = new Set([...(category ? [category.id] : []),
      ...(signal.activity.now_plan_interests ?? []).map(({ interest_id }) => interest_id).filter((id) => allowed.has(id))]);
    const age = Math.max(0, (now.getTime() - signal.date.getTime()) / day);
    const score = signal.weight * 2 ** (-age / 21);
    for (const id of interestIds) {
      const byActivity = evidence.get(id) ?? new Map<string, number>();
      byActivity.set(signal.key, Math.max(byActivity.get(signal.key) ?? 0, score));
      evidence.set(id, byActivity);
    }
  }
  return [...evidence].flatMap(([id, records]) => {
    const score = [...records.values()].reduce((sum, n) => sum + n, 0);
    const interest = allowed.get(id);
    return interest && records.size >= 2 && score >= 3.5 ? [{ ...interest, score }] : [];
  }).sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug));
}

export async function learnedInterests(account: string, scope: "organic" | "ads", now = new Date()) {
  if (!await hasMonetization()) return [];
  const prefs = await discoveryPreferences(account);
  if (scope === "organic" ? !prefs.organic_affinities : !prefs.personalized_ads) return [];
  const since = new Date(Math.max(now.getTime() - 60 * day, prefs.reset_at?.getTime() ?? 0));
  const activity = { AND: [
    visibleActivityWhere(account), { invite_visibility: "PUBLIC" as const, community_id: null, status: { not: "CANCELLED" as const } },
  ] };
  const posts = visiblePostWhere(account, { invite_visibility: "PUBLIC", community_id: null, activity_id: { not: null },
    activities: { is: activity } });
  const select = { id: true, activity_categories: { select: { slug: true } },
    ...((await hasNowMode()) && { now_plan_interests: { select: { interest_id: true }, take: 12 } }) } as const;
  const [created, joined, likes, saves, catalog, excluded] = await Promise.all([
    prisma.activities.findMany({ where: { ...activity, creator_id: account, created_at: { gt: since } },
      select: { ...select, created_at: true }, orderBy: { created_at: "desc" }, take: 60 }),
    prisma.activity_participants.findMany({ where: { user_id: account, joined_at: { gt: since }, activities: { is: {
      ...activity, creator_id: { not: account },
    } } }, select: { activity_id: true, joined_at: true, activities: { select } }, orderBy: { joined_at: "desc" }, take: 60 }),
    prisma.post_likes.findMany({ where: { user_id: account, created_at: { gt: since }, posts: { is: posts } },
      select: { created_at: true, posts: { select: { activities: { select } } } }, orderBy: { created_at: "desc" }, take: 60 }),
    prisma.post_saves.findMany({ where: { user_id: account, created_at: { gt: since }, posts: { is: posts } },
      select: { created_at: true, posts: { select: { activities: { select } } } }, orderBy: { created_at: "desc" }, take: 60 }),
    prisma.interests.findMany({ where: { slug: { in: [...eligible] }, user_interests: { none: { user_id: account } } },
      select: { id: true, slug: true, name: true } }),
    prisma.affinity_feedback.findMany({ where: { account_id: account, OR: [{ dismissed: true }, { snooze_until: { gt: now } }] },
      select: { interest_id: true } }),
  ]);
  const skipped = new Set(excluded.map(({ interest_id }) => interest_id));
  return affinityScores([
    ...created.map((row) => ({ key: row.id, date: row.created_at, weight: 4, activity: row })),
    ...joined.map((row) => ({ key: row.activity_id, date: row.joined_at, weight: 3, activity: row.activities })),
    ...[...likes.map((row) => ({ ...row, weight: 1 })), ...saves.map((row) => ({ ...row, weight: 2.5 }))]
      .flatMap((row) => row.posts.activities ? [{ key: row.posts.activities.id, date: row.created_at,
        weight: row.weight, activity: row.posts.activities }] : []),
  ], catalog.filter(({ id }) => !skipped.has(id)), now).slice(0, 8);
}

export async function giveAffinityFeedback(account: string, interest: string, kind: "add" | "later" | "dismiss") {
  if (!await hasMonetization()) return false;
  const candidates = await learnedInterests(account, "organic");
  if (!candidates.some(({ id }) => id === interest)) return false;
  if (kind === "add") {
    await prisma.user_interests.createMany({ data: { user_id: account, interest_id: interest }, skipDuplicates: true });
  } else {
    const data = { dismissed: kind === "dismiss", snooze_until: kind === "later" ? new Date(Date.now() + feedbackDays * day) : null };
    await prisma.affinity_feedback.upsert({ where: { account_id_interest_id: { account_id: account, interest_id: interest } },
      create: { account_id: account, interest_id: interest, ...data }, update: data });
  }
  return true;
}

export async function updateDiscoveryPreferences(account: string, flags: {
  organic_affinities: boolean; personalized_ads: boolean; analytics_opt_out: boolean; destination_events: boolean;
}, reset: boolean) {
  if (!await hasMonetization()) return false;
  await prisma.$transaction(async (tx) => {
    const values = { ...flags, ...(reset && { reset_at: new Date() }) };
    await tx.discovery_preferences.upsert({ where: { account_id: account }, create: { account_id: account, ...values }, update: values });
    if (reset) await tx.affinity_feedback.deleteMany({ where: { account_id: account } });
  });
  return true;
}
