"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/validation";
import { prisma } from "@/lib/prisma";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { hasMonetization } from "@/server/monetization-schema";
import { giveAffinityFeedback, updateDiscoveryPreferences } from "@/server/personalization";
import { storeSavedSearch } from "@/server/saved-searches";

const error = { message: "Could not save your preference. Try again." };

export async function personalizationAction(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await getCurrentUserOrRedirect();
  try {
    const enabled = await updateDiscoveryPreferences(viewer.id, {
      organic_affinities: form.has("organic"), personalized_ads: form.has("ads"), analytics_opt_out: form.has("analyticsOptOut"), destination_events: form.has("destinations"),
    }, form.get("operation") === "reset");
    if (!enabled) return error;
    for (const route of ["/home", "/membership", "/explore"]) revalidatePath(route);
    return { message: form.get("operation") === "reset" ? "Learned interests reset." : "Preferences saved.", success: true };
  } catch { return error; }
}

export async function interestFeedbackAction(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await getCurrentUserOrRedirect();
  const interest = z.uuid().safeParse(form.get("interest"));
  const operation = z.enum(["add", "later", "dismiss"]).safeParse(form.get("operation"));
  if (!interest.success || !operation.success) return error;
  try {
    if (!await giveAffinityFeedback(viewer.id, interest.data, operation.data)) return error;
    revalidatePath("/home"); revalidatePath("/membership"); revalidatePath("/explore");
    return { message: operation.data === "add" ? "Interest added." : "Preference saved.", success: true };
  } catch { return error; }
}

export async function savedSearchAction(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await getCurrentUserOrRedirect();
  try {
    if (!await hasMonetization()) return { message: "Saved searches are unavailable." };
    const id = z.uuid().safeParse(form.get("searchId"));
    if (id.success) {
      await prisma.saved_discover_searches.deleteMany({ where: { id: id.data, account_id: viewer.id } });
    } else {
      const input = new URLSearchParams();
      for (const key of ["q", "city", "category", "time"]) {
        const value = form.get(key);
        if (typeof value === "string") input.set(key, value);
      }
      if (!await storeSavedSearch(viewer.id, input, form.has("alerts"))) {
        return { message: "Choose at least one filter and use up to 120 search characters. Premium includes up to 30 saved searches." };
      }
    }
    revalidatePath("/membership"); revalidatePath("/explore");
    return { message: id.success ? "Saved search removed." : "Search saved.", success: true };
  } catch { return { message: "Could not update saved searches. Try again." }; }
}
