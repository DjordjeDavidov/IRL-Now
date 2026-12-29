"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import type { FormState } from "@/lib/validation";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { hasBusinessAccessTables, managedBusinessWhere } from "@/server/business-access";
import { activityIdPattern } from "@/server/plan-queries";
import { cleanSocialPhoto, removeSocialPhoto, uploadSocialPhoto } from "@/server/social-media";
import { hasSocialFeed } from "@/server/social-schema";

const accessError = { message: "Business publishing is unavailable for this account." };

export async function saveBusinessUpdate(businessId: string, updateId: string | null, _: FormState, form: FormData): Promise<FormState> {
  const viewer = await getCurrentUserOrRedirect();
  if (!activityIdPattern.test(businessId) || (updateId && !activityIdPattern.test(updateId)) || !await hasSocialFeed()) return accessError;
  const content = String(form.get("content") ?? "").trim();
  const event = String(form.get("eventId") ?? "");
  const remove = form.get("removePhoto") === "yes";
  const selected = form.get("image");
  const file = selected instanceof File && selected.size > 0 ? selected : null;
  if (content.length > 1000 || (event && !activityIdPattern.test(event)) || (!content && !file && (remove || !updateId))) {
    return { message: "Add an update or photo and choose an existing event if needed." };
  }
  const id = updateId ?? randomUUID();
  let newPhoto: string | null = null;
  let oldPhoto: string | null = null;
  const roles = await hasBusinessAccessTables();
  const permission = managedBusinessWhere(viewer.id, roles, businessId);
  try {
    if (!await prisma.business_profiles.findFirst({ where: permission, select: { id: true } })) return accessError;
    if (event && !await prisma.business_events.findFirst({ where: { id: event, business_id: businessId }, select: { id: true } })) {
      return { message: "Choose an event belonging to this business." };
    }
    if (file) {
      const bytes = await cleanSocialPhoto(file);
      if (!bytes) return { message: "Choose a valid JPG, PNG, or WebP photo up to 8 MB." };
      newPhoto = await uploadSocialPhoto("business-updates", id, bytes);
      if (!newPhoto) return { message: "The photo could not upload. Try again or remove it." };
    }
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM public.business_profiles WHERE id = ${businessId}::uuid FOR UPDATE`;
      await tx.business_profiles.findFirstOrThrow({ where: permission, select: { id: true } });
      if (event) await tx.business_events.findFirstOrThrow({ where: { id: event, business_id: businessId }, select: { id: true } });
      const previous = updateId ? await tx.business_updates.findFirstOrThrow({ where: { id, business_id: businessId }, select: { image_path: true } }) : null;
      oldPhoto = previous?.image_path ?? null;
      const image_path = newPhoto ?? (remove ? null : oldPhoto);
      if (!content && !image_path) throw new Error("Empty update");
      const data = { content, show_venue: form.get("showVenue") === "yes", event_id: event || null, image_path };
      if (updateId) await tx.business_updates.update({ where: { id }, data: { ...data, updated_at: new Date() } });
      else await tx.business_updates.create({ data: { ...data, business_id: businessId, id } });
    });
  } catch {
    const stored = newPhoto ? await prisma.business_updates.findUnique({ where: { id }, select: { image_path: true } }).catch(() => undefined) : undefined;
    if (newPhoto && stored !== undefined && stored?.image_path !== newPhoto) await removeSocialPhoto("business-updates", id, newPhoto);
    return { message: "Could not save the update. Try again." };
  }
  if ((newPhoto || remove) && oldPhoto) await removeSocialPhoto("business-updates", id, oldPhoto);
  for (const path of [`/business/${businessId}`, `/business/manage/${businessId}`, "/home"]) revalidatePath(path);
  return { message: updateId ? "Update saved." : "Update published.", success: true };
}

export async function deleteBusinessUpdate(businessId: string, id: string, _: FormState): Promise<FormState> {
  const viewer = await getCurrentUserOrRedirect();
  if (!activityIdPattern.test(businessId) || !activityIdPattern.test(id) || !await hasSocialFeed()) return accessError;
  const roles = await hasBusinessAccessTables();
  try {
    const image = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM public.business_profiles WHERE id = ${businessId}::uuid FOR UPDATE`;
      await tx.business_profiles.findFirstOrThrow({ where: managedBusinessWhere(viewer.id, roles, businessId), select: { id: true } });
      const update = await tx.business_updates.findFirstOrThrow({ where: { id, business_id: businessId }, select: { image_path: true } });
      await tx.business_updates.delete({ where: { id } });
      return update.image_path;
    });
    if (image) await removeSocialPhoto("business-updates", id, image);
    for (const path of [`/business/${businessId}`, `/business/manage/${businessId}`, "/home"]) revalidatePath(path);
    return { message: "Update deleted.", success: true };
  } catch {
    return { message: "This update is unavailable for management." };
  }
}
