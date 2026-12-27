"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { InteractionState } from "@/lib/interaction-state";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { hasBusinessAccessTables, respondToBusinessInvite, revokeBusinessAccess, sendBusinessInvite } from "@/server/business-access";
import { invalidateDiscoverMap } from "@/server/discover-map-invalidation";

const businessChange = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("invite"), id: z.uuid(), username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,30}$/), role: z.enum(["OWNER", "MANAGER"]) }),
  z.object({ operation: z.enum(["accept", "decline"]), id: z.uuid() }),
  z.object({ operation: z.literal("remove"), id: z.uuid(), userId: z.uuid() }),
]);

export async function changeBusinessAccessAction(_: InteractionState, form: FormData): Promise<InteractionState> {
  const viewer = await getCurrentUserOrRedirect();
  const parsed = businessChange.safeParse(Object.fromEntries(form));
  const error = { status: "error", message: "This business access request is unavailable." } as const;
  if (!parsed.success) return error;
  const change = parsed.data;
  try {
    if (!await hasBusinessAccessTables()) return error;
    let updated = false;
    if (change.operation === "invite") updated = await sendBusinessInvite(viewer.id, change.id, change.username, change.role);
    else if (change.operation === "remove") updated = await revokeBusinessAccess(viewer.id, change.id, change.userId);
    else updated = await respondToBusinessInvite(viewer.id, change.id, change.operation === "accept");
    if (!updated) return error;
  } catch {
    return error;
  }
  if (change.operation === "accept") await invalidateDiscoverMap();
  revalidatePath("/business", "layout");
  revalidatePath("/activity");
  revalidatePath("/explore");
  const message = change.operation === "invite" ? "Invitation sent to Notifications."
    : change.operation === "accept" ? "Invitation accepted."
    : change.operation === "decline" ? "Invitation declined." : "Business access updated.";
  return { status: "success", message };
}
