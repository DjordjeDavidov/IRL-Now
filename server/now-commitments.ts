import "server-only";

import type { Prisma } from "@prisma/client";

export const ordinaryPlanDuration = 60 * 60_000;

export function lockUserCommitment(tx: Prisma.TransactionClient, viewer: string) {
  return tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('irl-now-commitment'), hashtext(${viewer}))`;
}

export async function conflictsWithNowGroup(tx: Prisma.TransactionClient, viewer: string, start: Date) {
  const [schema] = await tx.$queryRaw<{ ready: boolean }[]>`SELECT to_regclass('public.now_group_members') IS NOT NULL AS ready`;
  if (!schema?.ready) return false;
  await lockUserCommitment(tx, viewer);
  return Boolean(await tx.now_group_members.count({ where: {
    user_id: viewer, state: "ACCEPTED", group: { is: {
      status: { in: ["RECRUITING", "CLOSED", "STARTED"] },
      starts_at: { lt: new Date(start.getTime() + ordinaryPlanDuration) }, ends_at: { gt: start },
    } },
  } }));
}
