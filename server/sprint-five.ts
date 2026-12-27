import "server-only";

import { prisma } from "@/lib/prisma";

export async function hasConnectionTables() {
  const [row] = await prisma.$queryRaw<{ ready: boolean }[]>`
    SELECT to_regclass('public.connections') IS NOT NULL AS ready
  `;
  return row.ready;
}

export async function hasBusinessTables() {
  const [row] = await prisma.$queryRaw<{ ready: boolean }[]>`
    SELECT to_regclass('public.business_profiles') IS NOT NULL
      AND to_regclass('public.business_events') IS NOT NULL
      AND to_regclass('public.activity_business_links') IS NOT NULL AS ready
  `;
  return row.ready;
}
