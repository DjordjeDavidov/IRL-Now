import "server-only";

import type { Prisma } from "@prisma/client";
import { chatIdPattern } from "@/lib/chat";
import { normalizeInterest, type CatalogInterest } from "@/lib/now-mode";
import { prisma } from "@/lib/prisma";

let schema: { at: number; ready: boolean } | undefined;

export async function hasNowMode() {
  if (schema && Date.now() - schema.at < 15_000) return schema.ready;
  const missing = await prisma.$queryRaw<{ name: string }[]>`
    SELECT name FROM unnest(ARRAY[
      'now_interest_catalog', 'now_interest_favorites', 'now_interest_suggestions', 'now_plan_interests',
      'now_availability', 'now_groups', 'now_group_members', 'now_group_messages'
    ]) AS required(name)
    WHERE to_regclass('public.' || name) IS NULL
  `;
  if (missing.length && (!schema || schema.ready)) {
    console.warn("IRL Now database schema is incomplete. Check migration 20261227000600_add_irl_now_mode.", missing.map(({ name }) => name));
  }
  schema = { at: Date.now(), ready: missing.length === 0 };
  return schema.ready;
}

export async function interestCatalog(): Promise<CatalogInterest[]> {
  const ready = await hasNowMode();
  const rows = await prisma.interests.findMany({ orderBy: [{ name: "asc" }, { id: "asc" }], select: {
    id: true, name: true, slug: true,
    ...(ready && { now_catalog: { select: { key: true, categories: true, aliases: true, specific: true } } }),
  } });
  const items = rows.map(({ id, name, slug, now_catalog }) => ({
    id, name, ...(now_catalog ?? { key: slug, categories: [], aliases: [], specific: false }),
    preferred: now_catalog?.key === slug,
  }));
  return items.sort((a, b) => Number(b.preferred) - Number(a.preferred));
}

export async function interestWeights() {
  if (!await hasNowMode()) return undefined;
  return new Map((await interestCatalog()).map((interest) => [interest.id, interest]));
}

export function readInterestIds(values: FormDataEntryValue[], max: number) {
  const ids = Array.from(new Set(values.map((id) => typeof id === "string" ? id.toLowerCase() : "")));
  return ids.length <= max && ids.every((id) => chatIdPattern.test(id)) ? ids : null;
}

export async function favoriteInterests(userId: string) {
  if (!await hasNowMode()) return [];
  return (await prisma.now_interest_favorites.findMany({ where: { user_id: userId }, select: { interest_id: true } })).map((row) => row.interest_id);
}

export async function availabilityCatalog(userId: string) {
  const [catalog, choices, favorites] = await Promise.all([
    interestCatalog(),
    prisma.user_interests.findMany({ where: { user_id: userId }, select: { interest_id: true } }),
    favoriteInterests(userId),
  ]);
  const selected = new Set(choices.map(({ interest_id }) => interest_id));
  const favorite = new Set(favorites);
  return { catalog: catalog.sort((a, b) => Number(favorite.has(b.id)) - Number(favorite.has(a.id)) || Number(selected.has(b.id)) - Number(selected.has(a.id))),
    selected, favorite };
}

export async function saveFavorites(tx: Prisma.TransactionClient, userId: string, favorites: string[]) {
  await tx.now_interest_favorites.deleteMany({ where: { user_id: userId, interest_id: { notIn: favorites } } });
  if (favorites.length) await tx.now_interest_favorites.createMany({ data: favorites.map((interest_id) => ({ user_id: userId, interest_id })), skipDuplicates: true });
}

export async function savePlanInterests(tx: Prisma.TransactionClient, activityId: string, ids: string[]) {
  if (ids.length && await tx.interests.count({ where: { id: { in: ids } } }) !== ids.length) throw new Error("Invalid plan interests");
  await tx.now_plan_interests.deleteMany({ where: { activity_id: activityId, interest_id: { notIn: ids } } });
  if (ids.length) await tx.now_plan_interests.createMany({ data: ids.map((interest_id) => ({ activity_id: activityId, interest_id })), skipDuplicates: true });
}

export function interestSuggestion(raw: string) {
  const label = raw.normalize("NFKC").trim().replace(/ {2,}/g, " ");
  const key = normalizeInterest(label);
  if (label.length < 3 || label.length > 80 || !/^[\p{L}\p{M}\p{N} &'+-]+$/u.test(label) ||
    !/\p{L}.*\p{L}/u.test(key) || /(?:https?|www|tiktok|instagram)|\b(?:fuck|shit|nazi)\b|([^\s])\1{4,}/iu.test(key)) return null;
  return { label, normalized: key };
}
