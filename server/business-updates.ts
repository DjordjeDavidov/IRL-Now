import "server-only";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { cityForVenue } from "@/lib/discover";
import { publicBusinessWhere } from "@/server/business";
import { hasSocialFeed } from "@/server/social-schema";

const updateSelect = {
  id: true, content: true, show_venue: true, created_at: true, image_path: true,
  business: { select: { id: true, name: true, logo_url: true, address: true } },
  event: { select: { id: true, title: true } },
} satisfies Prisma.business_updatesSelect;

function project(row: Prisma.business_updatesGetPayload<{ select: typeof updateSelect }>) {
  const { image_path, ...data } = row;
  return { ...data, image: image_path ? `/api/business/updates/${row.id}/image` : null };
}

async function readUpdates(viewer: string | undefined, filter: Prisma.business_profilesWhereInput, take: number) {
  if (!await hasSocialFeed()) return [];
  const rows = await prisma.business_updates.findMany({ where: { business: { is: { AND: [publicBusinessWhere(viewer), filter] } } },
    select: updateSelect, orderBy: [{ created_at: "desc" }, { id: "desc" }], take });
  return rows.map(project);
}

export function publicBusinessUpdates(id: string, viewer?: string) {
  return readUpdates(viewer, { id }, 30);
}

export function homeBusinessUpdates(viewer: string, tab: string, city: string | null) {
  if (tab === "following") return readUpdates(viewer, { owner: { is: { follows_follows_following_idTousers: { some: { follower_id: viewer } } } } }, 6);
  if (!city) return Promise.resolve([]);
  const nearby = cityForVenue(city);
  return readUpdates(viewer, { city: { in: [...(nearby?.aliases ?? [city])], mode: "insensitive" } }, 6);
}

export type BusinessUpdateCardData = ReturnType<typeof project>;
