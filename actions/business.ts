"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { businessEventFields, businessEventInstant, businessFields } from "@/lib/business";
import { prisma } from "@/lib/prisma";
import type { InteractionState } from "@/lib/interaction-state";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { hasBusinessAccessTables, managedBusinessWhere, withinBusiness } from "@/server/business-access";
import { confirmedBusinessLocation } from "@/server/business-location";
import { uploadBusinessPhoto } from "@/server/business-media";
import { invalidateDiscoverMap } from "@/server/discover-map-invalidation";
import { hasCompletedBusinessOnboarding } from "@/server/onboarding";
import { activityIdPattern } from "@/server/plan-queries";
import { hasBusinessTables } from "@/server/sprint-five";

const error = (message: string): InteractionState => ({ status: "error", message });

async function refreshBusiness(id: string) {
  await invalidateDiscoverMap();
  revalidatePath("/explore");
  revalidatePath("/business", "layout");
  revalidatePath(`/business/${id}`);
}

export async function saveBusinessAction(id: string | null, _: InteractionState, form: FormData): Promise<InteractionState> {
  const viewer = await getCurrentUserOrRedirect();
  if (id && !activityIdPattern.test(id)) return error("Business unavailable.");
  if (!id && !viewer.profile?.full_name && !await hasCompletedBusinessOnboarding(viewer.id)) redirect("/onboarding");
  const parsed = businessFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return error(parsed.error.issues[0]?.path[0] === "website"
    ? "Enter a full website or booking URL." : "Check the business name, category, address and optional fields.");
  const data = parsed.data;
  const businessId = id ?? randomUUID();
  try {
    if (!await hasBusinessTables()) return error("Business profiles require the pending database update.");
    const roles = await hasBusinessAccessTables();
    const where = managedBusinessWhere(viewer.id, roles, businessId);
    const existing = id ? await prisma.business_profiles.findFirst({ where, select: { id: true, address: true } }) : null;
    if (id && !existing) return error("Business unavailable.");
    const receipt = form.get("venueReceipt");
    const location = confirmedBusinessLocation(viewer.id, data.address, receipt);
    if ((!existing || existing.address !== data.address || receipt) && !location) {
      return error("Choose the public business address from the location suggestions.");
    }
    const [logo, cover] = await Promise.all([
      uploadBusinessPhoto(form.get("logo"), businessId, "avatar"),
      uploadBusinessPhoto(form.get("cover"), businessId, "cover"),
    ]);
    const fields = {
      name: data.name, category: data.category, description: data.description, website_url: data.website || null,
      public_contact: data.contact || null, logo_url: logo?.url, cover_url: cover?.url,
    };
    if (existing) {
      const saved = await withinBusiness(businessId, async (tx) => {
        const updated = await tx.business_profiles.updateMany({
          where: { ...where, ...(!location && { address: data.address }) },
          data: { ...fields, ...location },
        });
        return updated.count === 1;
      });
      if (!saved) return error("Business unavailable or its address changed. Refresh and try again.");
    } else {
      if (!location) return error("Choose an address from the suggestions.");
      await prisma.business_profiles.create({
        data: { id: businessId, ...fields, ...location, owner: { connect: { id: viewer.id, status: "ACTIVE" } } }, select: { id: true },
      });
    }
  } catch {
    return error("Could not save the business profile. Check any images and try again.");
  }
  await refreshBusiness(businessId);
  redirect(`/business/manage/${businessId}`);
}

export async function saveBusinessEventAction(businessId: string, id: string | null, _: InteractionState, form: FormData): Promise<InteractionState> {
  const viewer = await getCurrentUserOrRedirect();
  if (!activityIdPattern.test(businessId) || (id && !activityIdPattern.test(id))) return error("Business event unavailable.");
  const parsed = businessEventFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return error("Check the event title, description, category and optional booking or price.");
  const data = parsed.data;
  const instant = businessEventInstant(data.date, data.time, data.timezone);
  if (!instant || instant <= new Date()) return error("Choose an unambiguous future date and time in a valid event timezone.");
  try {
    if (!await hasBusinessTables()) return error("Business events require the pending database update.");
    const manager = managedBusinessWhere(viewer.id, await hasBusinessAccessTables(), businessId);
    const business = await prisma.business_profiles.findFirst({ where: manager, select: { id: true } });
    if (!business) return error("Business unavailable.");
    const eventWhere = { id: id ?? "", business: { is: manager } };
    if (id && !await prisma.business_events.findFirst({ where: eventWhere, select: { id: true } })) return error("Business event unavailable.");
    if (!await prisma.activity_categories.count({ where: { id: data.categoryId } })) return error("Choose an available event category.");
    const eventId = id ?? randomUUID();
    const photo = await uploadBusinessPhoto(form.get("image"), eventId, "post");
    const fields = {
      title: data.title, description: data.description, category_id: data.categoryId, start_time: instant, timezone: data.timezone,
      price: data.price || null, booking_url: data.booking || null, image_url: photo?.url,
    };
    const saved = await withinBusiness(businessId, async (tx) => {
      if (id) {
        const result = await tx.business_events.updateMany({ where: eventWhere, data: fields });
        return result.count === 1;
      }
      if (!await tx.business_profiles.count({ where: manager })) return false;
      await tx.business_events.create({ data: { ...fields, id: eventId, business_id: businessId }, select: { id: true } });
      return true;
    });
    if (!saved) return error("Business event unavailable.");
  } catch {
    return error("Could not save the business event. Check the image and try again.");
  }
  await refreshBusiness(businessId);
  redirect(`/business/manage/${businessId}`);
}

export async function deleteBusinessEventAction(_: InteractionState, form: FormData): Promise<InteractionState> {
  const viewer = await getCurrentUserOrRedirect();
  const id = String(form.get("activityId") ?? "");
  const businessId = String(form.get("businessId") ?? "");
  if (!activityIdPattern.test(businessId) || !activityIdPattern.test(id)) return error("Business event unavailable.");
  try {
    if (!await hasBusinessTables()) return error("Business event unavailable.");
    const manager = managedBusinessWhere(viewer.id, await hasBusinessAccessTables(), businessId);
    const removed = await withinBusiness(businessId, (tx) => tx.business_events.deleteMany({ where: { id, business: { is: manager } } }));
    if (!removed.count) return error("Business event unavailable.");
  } catch {
    return error("Could not delete the event. Try again.");
  }
  await refreshBusiness(businessId);
  return { status: "success", message: "Business event deleted." };
}

export async function saveBusinessNotificationPreference(id: string, _: InteractionState, form: FormData): Promise<InteractionState> {
  const viewer = await getCurrentUserOrRedirect();
  if (!activityIdPattern.test(id) || !await hasBusinessAccessTables()) return error("These preferences are unavailable.");
  const emailUpdates = form.get("emailUpdates") === "yes";
  try {
    const saved = await withinBusiness(id, async (tx) => {
      if (!await tx.business_profiles.count({ where: managedBusinessWhere(viewer.id, true, id) })) return false;
      await tx.business_notification_preferences.upsert({
        where: { business_id_user_id: { business_id: id, user_id: viewer.id } },
        create: { business_id: id, user_id: viewer.id, email_updates: emailUpdates },
        update: { email_updates: emailUpdates },
      });
      return true;
    });
    if (!saved) return error("These preferences are unavailable.");
  } catch {
    return error("Could not save your notification preferences.");
  }
  return { status: "success", message: "Notification preference saved." };
}
