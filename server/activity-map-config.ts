import "server-only";

import { prisma } from "@/lib/prisma";

// Check readiness without attempting database changes or referencing a missing relation.
export async function hasPublicPlanLocations(db: Pick<typeof prisma, "$queryRaw"> = prisma) {
  const [row] = await db.$queryRaw<{ ready: boolean }[]>`SELECT to_regclass('public.activity_public_locations') IS NOT NULL AS ready`;
  return row?.ready === true;
}

export async function hasPublicLocationDetails(db: Pick<typeof prisma, "$queryRaw"> = prisma) {
  const [row] = await db.$queryRaw<{ ready: boolean }[]>`SELECT EXISTS (
    SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
      AND table_name = 'activity_public_locations' AND column_name = 'location_details'
  ) AS ready`;
  return row?.ready === true;
}
