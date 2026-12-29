"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/validation";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { changeCampaign, createCampaign, parseCampaignDay } from "@/server/promotions";

const draft = z.object({
  target: z.string().regex(/^(EVENT|UPDATE):[0-9a-f-]{36}$/i),
  objective: z.enum(["REACH", "DETAILS", "VISIT"]),
  category: z.string().min(2).max(80),
  dailyMinor: z.number().int().positive(),
  totalMinor: z.number().int().positive(),
});

function euros(value: FormDataEntryValue | null) {
  const input = String(value ?? "");
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(input)) return NaN;
  const [whole, cents = ""] = input.split(".");
  return Number(whole) * 100 + Number(cents.padEnd(2, "0"));
}

export async function createCampaignAction(business: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await getCurrentUserOrRedirect();
  const target = draft.safeParse({ target: form.get("target"), objective: form.get("objective"),
    category: form.get("category"), dailyMinor: euros(form.get("daily")), totalMinor: euros(form.get("total")) });
  const start = parseCampaignDay(String(form.get("start") ?? ""));
  const end = parseCampaignDay(String(form.get("end") ?? ""));
  if (!z.uuid().safeParse(business).success || !target.success || !start || !end) {
    return { message: "Check the public content, dates, category and budgets." };
  }
  const [kind, targetId] = target.data.target.split(":");
  if (!z.uuid().safeParse(targetId).success) return { message: "Choose eligible public content." };
  try {
    const created = await createCampaign(actor.id, business, {
      ...target.data, targetKind: kind === "EVENT" ? "EVENT" : "UPDATE", targetId, region: form.has("region"), start, end,
    });
    if (!created) return { message: "Could not create the draft. Check the selected content, venue, dates and sandbox budgets." };
    revalidatePath(`/business/manage/${business}/promotions`);
    return { message: "Sandbox campaign draft created.", success: true };
  } catch { return { message: "Campaign drafts are temporarily unavailable. Try again." }; }
}

export async function changeCampaignAction(business: string, id: string, _: FormState, form: FormData): Promise<FormState> {
  const actor = await getCurrentUserOrRedirect();
  const action = z.enum(["submit", "activate", "pause", "cancel"]).safeParse(form.get("operation"));
  if (!action.success || !z.uuid().safeParse(id).success || !z.uuid().safeParse(business).success) return { message: "Campaign is unavailable." };
  try {
    if (!await changeCampaign(actor.id, business, id, action.data)) return { message: "This campaign action is unavailable." };
    revalidatePath(`/business/manage/${business}/promotions`); revalidatePath("/home");
    return { message: "Sandbox campaign updated.", success: true };
  } catch { return { message: "Could not update the campaign. Try again." }; }
}
