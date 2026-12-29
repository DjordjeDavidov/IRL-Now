import "server-only";

import { prisma } from "@/lib/prisma";

let capability: { checked: number; ready: boolean } | undefined;

export async function hasSocialFeed() {
  if (capability && Date.now() - capability.checked < 15_000) return capability.ready;
  const [state] = await prisma.$queryRaw<{ ready: boolean }[]>`
    SELECT to_regclass('public.moment_venues') IS NOT NULL
      AND to_regclass('public.post_friend_tags') IS NOT NULL
      AND to_regclass('public.post_comment_threads') IS NOT NULL
      AND to_regclass('public.business_updates') IS NOT NULL AS ready
  `;
  capability = { checked: Date.now(), ready: state?.ready === true };
  return capability.ready;
}
