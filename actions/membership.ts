"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/validation";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { applySandboxMembershipEvent, dismissPremiumWelcome } from "@/server/membership";

export async function welcomeDismissal() {
  const account = await getCurrentUserOrRedirect();
  await dismissPremiumWelcome(account.id);
  revalidatePath("/home");
}

const eventSchema = z.object({
  operation: z.enum(["RENEW", "CANCEL", "REFUND"]),
  id: z.uuid(),
  currency: z.enum(["EUR", "RSD"]),
});

export async function sandboxMembershipAction(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await getCurrentUserOrRedirect();
  const parsed = eventSchema.safeParse({ id: form.get("event"), operation: form.get("operation"), currency: form.get("currency") });
  if (!parsed.success) return { message: "Choose a sandbox membership action." };
  try {
    const { id, operation: type, currency } = parsed.data;
    const outcome = await applySandboxMembershipEvent({ id, account: viewer.id, type, currency });
    if (outcome === "unavailable") return { message: "Sandbox membership is unavailable." };
    if (outcome === "inactive") return { message: "There is no active sandbox subscription." };
    revalidatePath("/home");
    revalidatePath("/membership");
    return { message: outcome === "duplicate" ? "This sandbox event was already recorded." : "Sandbox membership updated.", success: true };
  } catch { return { message: "Could not update sandbox membership. Try again." }; }
}
