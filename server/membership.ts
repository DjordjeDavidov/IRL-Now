import "server-only";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { monetizationConfig } from "@/server/monetization-config";
import { hasMonetization } from "@/server/monetization-schema";

const welcomeId = "premium-welcome-v1";
const dayMs = 86_400_000;
type Grant = { source: string; starts_at: Date; ends_at: Date; state: string };

export function describeMembership(grants: Grant[], now: Date) {
  const active = grants.filter((grant) => grant.starts_at <= now && grant.ends_at > now &&
    (grant.state === "ACTIVE" || grant.state === "CANCELLING"));
  const paid = active.find(({ source }) => source === "SANDBOX");
  const gift = active.find(({ source }) => source === "GIFT");
  const current = paid ?? gift;
  const last = [...grants].sort((a, b) => b.ends_at.getTime() - a.ends_at.getTime())[0];
  return {
    tier: paid ? "Premium" : gift ? "Gifted Premium" : "Free",
    premium: Boolean(current),
    state: current ? (current.state === "CANCELLING" ? "Cancels at period end" : "Active")
      : last?.state === "REFUNDED" ? "Refunded" : last ? "Expired" : "Free",
    endsAt: current?.ends_at ?? null,
    giftEndsAt: gift?.ends_at ?? null,
    giftDaysLeft: gift ? Math.ceil((gift.ends_at.getTime() - now.getTime()) / dayMs) : null,
  };
}

export async function getMembership(account: string, db: Prisma.TransactionClient = prisma, now = new Date()) {
  if (!await hasMonetization()) return describeMembership([], now);
  return describeMembership(await db.membership_grants.findMany({ where: { account_id: account },
    select: { source: true, starts_at: true, ends_at: true, state: true } }), now);
}

export async function maybeGrantLaunchGift(account: string, now = new Date()) {
  const gift = monetizationConfig.gift;
  const since = new Date(gift.eligibleSince);
  if (!gift.enabled || !Number.isFinite(since.getTime()) || !await hasMonetization()) return null;
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"membership:" + account}))`;
    const eligible = await tx.users.count({ where: { id: account, created_at: { gte: since }, status: "ACTIVE",
      email_verified: true, profiles: { isNot: null } } });
    if (eligible === 0) return null;
    await tx.membership_grants.createMany({ data: {
      account_id: account, source: "GIFT", starts_at: now, ends_at: new Date(now.getTime() + gift.days * dayMs),
      state: "ACTIVE",
    }, skipDuplicates: true });
    const [current, welcome] = await Promise.all([
      tx.membership_grants.findFirst({ where: { account_id: account, source: "GIFT", ends_at: { gt: now } },
        select: { ends_at: true } }),
      tx.announcement_templates.findFirst({ where: { id: welcomeId, dismissals: { none: { account_id: account } } },
        select: { title: true, body: true } }),
    ]);
    if (!current || !welcome) return null;
    return { title: welcome.title,
      body: gift.days === 90 ? welcome.body : `Enjoy ${gift.days} days of Premium on us. No credit card. No payment. No automatic renewal.` };
  });
}

export async function dismissPremiumWelcome(account: string) {
  if (!await hasMonetization()) return;
  await prisma.announcement_dismissals.createMany({
    data: { account_id: account, template_id: welcomeId }, skipDuplicates: true,
  });
}

type SandboxEvent = { id: string; account: string; type: "RENEW" | "CANCEL" | "REFUND"; currency: "EUR" | "RSD" };

export async function applySandboxMembershipEvent(event: SandboxEvent, now = new Date()) {
  // Only the server's sandbox adapter constructs this event. Future providers must authenticate their own payloads.
  if (!monetizationConfig.checkout || !await hasMonetization()) return "unavailable";
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"membership:" + event.account}))`;
    const eligible = await tx.users.count({ where: { id: event.account, status: "ACTIVE" } });
    if (!eligible) return "unavailable";
    const key = { account_id: event.account, source: "SANDBOX" };
    const current = await tx.membership_grants.findUnique({ where: { account_id_source: key } });
    const live = current && current.ends_at > now && current.state !== "REFUNDED";
    const id = "sandbox:" + event.account + ":" + event.id;
    if (await tx.subscription_events.findUnique({ where: { id }, select: { id: true } })) return "duplicate";
    if (event.type !== "RENEW" && !live) return "inactive";
    const start = live ? current.starts_at : now;
    const end = event.type === "RENEW" ? new Date((live ? current.ends_at : now).getTime() + 30 * dayMs)
      : event.type === "REFUND" ? now : current!.ends_at;
    const state = event.type === "RENEW" ? "ACTIVE" : event.type === "CANCEL" ? "CANCELLING" : "REFUNDED";
    await tx.subscription_events.create({ data: {
      id, account_id: event.account, provider: "SANDBOX", event_type: event.type, period_end: end,
      ...(event.type === "RENEW" && { receipt: { create: { currency: event.currency,
        amount_minor: monetizationConfig.prices[event.currency], pricing_version: monetizationConfig.version } } }),
    } });
    await tx.membership_grants.upsert({ where: { account_id_source: key },
      create: { ...key, starts_at: start, ends_at: end, state }, update: { starts_at: start, ends_at: end, state } });
    return "applied";
  });
}
