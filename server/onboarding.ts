import "server-only";

import { prisma } from "@/lib/prisma";
import { onboardingDraft, onboardingIntent } from "@/lib/onboarding";

export async function hasOnboardingStorage() {
  const [row] = await prisma.$queryRaw<{ ready: boolean }[]>`
    SELECT to_regclass('public.onboarding_states') IS NOT NULL AS ready
  `;
  return row.ready;
}

export async function readOnboarding(userId: string) {
  const row = await prisma.onboarding_states.findUnique({
    where: { user_id: userId },
    select: { intent: true, draft: true, step: true, version: true, age_confirmed_at: true, business_completed_at: true },
  });
  if (!row) return null;
  const intent = onboardingIntent.safeParse(row.intent);
  const draft = onboardingDraft.safeParse(row.draft);
  if (!intent.success || !draft.success) throw new Error("Invalid onboarding checkpoint.");
  return { ...row, intent: intent.data, draft: draft.data };
}

export async function hasCompletedBusinessOnboarding(userId: string) {
  if (!await hasOnboardingStorage()) return false;
  return Boolean(await prisma.onboarding_states.count({ where: { user_id: userId, business_completed_at: { not: null } } }));
}

export async function signedInDestination(userId: string, name: string | null | undefined) {
  if (name) return "/home" as const;
  if (!await hasOnboardingStorage()) return "/onboarding" as const;
  const state = await prisma.onboarding_states.findUnique({
    where: { user_id: userId }, select: { intent: true, business_completed_at: true },
  });
  return state?.business_completed_at && state.intent !== "PERSONAL" ? "/business/manage" as const : "/onboarding" as const;
}
