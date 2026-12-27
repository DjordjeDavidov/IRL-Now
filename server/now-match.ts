import "server-only";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { allocateNowGroups, blockKey, nowBatchSize, offerDeadline, offerKey, type NowMode, type NowSlot, type PoolUser, type VenueSetting } from "@/lib/now-mode";
import { hasNowMode } from "@/server/now-interests";
import { nowFormatPreference, nowWeather } from "@/server/now-context";
import { ordinaryPlanDuration } from "@/server/now-commitments";

export type NowTx = Prisma.TransactionClient;
export const personalAccount = { status: "ACTIVE" as const, profiles: { isNot: null } };
const interestSelection = { id: true, name: true, now_catalog: { select: { key: true, aliases: true, categories: true, specific: true } } } as const;
const availabilitySelection = {
  user_id: true, expires_at: true, mode: true, city: true, area: true, travel_km: true, setting: true, free_only: true, use_profile: true, interest_ids: true,
  user: { select: { user_interests: { select: { interests: { select: interestSelection }, now_favorite: { select: { user_id: true } } } } } },
} as const;

export function lockNowState(tx: NowTx) {
  return tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('irl-now-availability-v1'))`;
}

export function groupSlot(group: { interest_id: string; interest_key: string; mode: string; city: string; area: string; setting: string; starts_at: Date; ends_at: Date; capacity: number }): NowSlot {
  return { interestId: group.interest_id, key: group.interest_key, mode: group.mode as NowSlot["mode"], city: group.city, area: group.area,
    setting: group.setting as VenueSetting, start: group.starts_at.getTime(), end: group.ends_at.getTime(), capacity: group.capacity };
}

export async function loadNowPool(tx: NowTx, now: Date, viewer?: string) {
  const rows = await tx.now_availability.findMany({
    where: { expires_at: { gt: now }, user: { is: personalAccount }, ...(viewer && { user_id: viewer }) },
    orderBy: [{ evaluated_at: { sort: "asc", nulls: "first" } }, { updated_at: "asc" }, { user_id: "asc" }], take: viewer ? 1 : nowBatchSize,
    select: availabilitySelection,
  });
  if (!rows.length) return [];
  const ids = rows.map((row) => row.user_id);
  const extraIds = [...new Set(rows.flatMap((row) => row.interest_ids))];
  const [additional, memberships, plans] = await Promise.all([
    extraIds.length ? tx.interests.findMany({ where: { id: { in: extraIds } }, select: interestSelection }) : [],
    tx.now_group_members.findMany({ where: { user_id: { in: ids }, OR: [
      { state: "ACCEPTED", group: { is: { ends_at: { gt: now }, status: { in: ["RECRUITING", "CLOSED", "STARTED"] } } } },
      { state: "INVITED", offered_until: { gt: now }, group: { is: { starts_at: { gt: now }, status: "RECRUITING" } } },
    ] }, select: { user_id: true, state: true, group: { select: { mode: true, interest_key: true, starts_at: true, ends_at: true } } } }),
    tx.activity_participants.findMany({ where: { user_id: { in: ids }, activities: { is: { status: { in: ["OPEN", "FULL"] },
      start_time: { gt: new Date(now.getTime() - ordinaryPlanDuration), lte: new Date(now.getTime() + 26 * ordinaryPlanDuration) } } } },
      select: { user_id: true, activities: { select: { start_time: true } } } }),
  ]);
  const extra = new Map(additional.map((interest) => [interest.id, interest]));
  const pool = new Map<string, PoolUser>();
  for (const row of rows) {
    const selected = new Map<string, PoolUser["interests"][number]>();
    const profile = row.user.user_interests;
    function remember(interest: typeof additional[number], favorite: boolean) {
      if (!interest.now_catalog?.specific) return;
      const key = interest.now_catalog.key;
      const previous = selected.get(key);
      if (!previous || favorite) selected.set(key, { id: interest.id, name: interest.name, ...interest.now_catalog, favorite });
    }
    for (const { interests, now_favorite } of profile) if (row.use_profile || row.interest_ids.includes(interests.id)) remember(interests, Boolean(now_favorite));
    for (const id of row.interest_ids) {
      const interest = extra.get(id);
      if (interest) remember(interest, false);
    }
    pool.set(row.user_id, { id: row.user_id, until: row.expires_at.getTime(), mode: row.mode as NowMode, city: row.city, area: row.area,
      travel: row.travel_km, setting: row.setting as VenueSetting, freeOnly: row.free_only, interests: [...selected.values()], commitments: [], offers: [] });
  }
  for (const row of memberships) {
    const user = pool.get(row.user_id);
    if (row.state === "ACCEPTED") user?.commitments.push({ start: row.group.starts_at.getTime(), end: row.group.ends_at.getTime() });
    else user?.offers.push(offerKey(row.group.mode, row.group.interest_key));
  }
  for (const row of plans) {
    const start = row.activities.start_time.getTime();
    pool.get(row.user_id)?.commitments.push({ start, end: start + ordinaryPlanDuration });
  }
  return [...pool.values()];
}

export async function expireNowMatches(tx: NowTx, now: Date) {
  await tx.$executeRaw`UPDATE public.now_group_members m SET state = 'LEFT'
    FROM public.users u WHERE m.user_id = u.id AND m.state = 'ACCEPTED' AND u.status <> 'ACTIVE'`;
  await tx.$executeRaw`UPDATE public.now_group_members m SET state = 'LEFT', catch_up = NULL
    WHERE m.state = 'ACCEPTED' AND EXISTS (
      SELECT 1 FROM public.now_groups g JOIN public.now_group_members peer ON peer.group_id = g.id
      JOIN public.blocks b ON (b.blocker_id = m.user_id AND b.blocked_id = peer.user_id)
        OR (b.blocked_id = m.user_id AND b.blocker_id = peer.user_id)
      WHERE g.id = m.group_id AND g.status IN ('RECRUITING','STARTED','CLOSED') AND g.ends_at > ${now}
        AND peer.state = 'ACCEPTED' AND (peer.accepted_at, peer.user_id) < (m.accepted_at, m.user_id)
    )`;
  await tx.$executeRaw`UPDATE public.now_groups g SET status = CASE
      WHEN g.chat_opened_at IS NULL OR NOT EXISTS (SELECT 1 FROM public.now_group_members m WHERE m.group_id = g.id AND m.state = 'ACCEPTED') THEN 'CANCELLED'
      WHEN g.ends_at <= ${now} THEN 'ENDED' ELSE 'CLOSED' END
    WHERE g.status IN ('RECRUITING','STARTED','CLOSED') AND (g.ends_at <= ${now} OR (g.status = 'RECRUITING' AND g.starts_at <= ${now}))`;
  await tx.$executeRaw`UPDATE public.now_group_members m SET state = 'EXPIRED' FROM public.now_groups g
    WHERE g.id = m.group_id AND m.state = 'INVITED' AND (g.status <> 'RECRUITING' OR m.offered_until <= ${now}
      OR NOT EXISTS (SELECT 1 FROM public.now_availability a JOIN public.users u ON u.id = a.user_id
        WHERE a.user_id = m.user_id AND a.expires_at >= g.ends_at AND u.status = 'ACTIVE'))`;
  await tx.$executeRaw`UPDATE public.now_group_members m SET state = 'EXPIRED'
    WHERE m.state = 'INVITED' AND EXISTS (
      SELECT 1 FROM public.now_group_members peer JOIN public.blocks b
        ON (b.blocker_id = m.user_id AND b.blocked_id = peer.user_id) OR (b.blocked_id = m.user_id AND b.blocker_id = peer.user_id)
      WHERE peer.group_id = m.group_id AND peer.state = 'ACCEPTED'
    )`;
}

let lastPass = 0;

export async function reconcileNow(force = false) {
  const started = Date.now();
  if (!force && started - lastPass < 10_000) return 0;
  if (!await hasNowMode()) return 0;
  const [weather, context] = await Promise.all([nowWeather(), nowFormatPreference()]);
  return prisma.$transaction(async (tx) => {
    const [lock] = await tx.$queryRaw<{ acquired: boolean }[]>`SELECT pg_try_advisory_xact_lock(hashtext('irl-now-availability-v1')) AS acquired`;
    if (!lock?.acquired) return 0;
    lastPass = started;
    const now = new Date();
    await expireNowMatches(tx, now);
    const pool = await loadNowPool(tx, now);
    if (!pool.length) return 0;
    const ids = pool.map(({ id }) => id);
    const groups = await tx.now_groups.findMany({
      where: { status: "RECRUITING", starts_at: { gt: now } }, orderBy: [{ starts_at: "asc" }, { id: "asc" }], take: nowBatchSize,
      select: { id: true, interest_id: true, interest_key: true, mode: true, city: true, area: true, setting: true, starts_at: true, ends_at: true, capacity: true,
        members: { select: { user_id: true, state: true } } },
    });
    const activeGroups = groups.map((group) => ({ ...groupSlot(group), id: group.id, previous: group.members.map(({ user_id }) => user_id),
      reserved: group.members.filter(({ state }) => state === "INVITED" || state === "ACCEPTED").map(({ user_id }) => user_id) }));
    const peers = Array.from(new Set([...ids, ...activeGroups.flatMap(({ reserved }) => reserved)]));
    const blocks = await tx.blocks.findMany({ where: { blocker_id: { in: peers }, blocked_id: { in: peers } }, select: { blocker_id: true, blocked_id: true } });
    const allocations = allocateNowGroups(pool, activeGroups, new Set(blocks.map((row) => blockKey(row.blocker_id, row.blocked_id))), weather, now.getTime(), context);
    const users = new Map(pool.map((user) => [user.id, user]));
    let count = 0;
    for (const { slot, groupId, invite } of allocations) {
      const id = groupId ?? (await tx.now_groups.create({ data: {
        interest_id: slot.interestId, interest_key: slot.key, city: slot.city, area: slot.area, mode: slot.mode, setting: slot.setting,
        capacity: slot.capacity, starts_at: new Date(slot.start), ends_at: new Date(slot.end),
      }, select: { id: true } })).id;
      const rows = invite.flatMap((user_id) => {
        const user = users.get(user_id);
        return user ? [{ user_id, group_id: id, offered_until: new Date(Math.min(user.until, offerDeadline(user, slot))) }] : [];
      });
      count += (await tx.now_group_members.createMany({ data: rows, skipDuplicates: true })).count;
    }
    await tx.now_availability.updateMany({ where: { user_id: { in: ids } }, data: { evaluated_at: now } });
    return count;
  }, { timeout: 25000 });
}
