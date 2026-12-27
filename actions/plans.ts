"use server";

import { redirect } from "next/navigation";
import { checkCityInput } from "@/server/location-service";
import { resolvePlanLocation } from "@/server/plan-location";
import { hasPublicLocationDetails, hasPublicPlanLocations } from "@/server/activity-map-config";
import { prisma } from "@/lib/prisma";
import { planCoverError, validatePlanForm, type PlanFormState, type PlanFormValues } from "@/lib/plans";
import type { InteractionState } from "@/lib/interaction-state";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { findPublicBusinessEvent, findPublicBusinessVenue } from "@/server/business";
import { findCreateCommunity } from "@/server/create-queries";
import { managePlan, publishPlan, revalidatePlanSurfaces } from "@/server/plan-mutations";
import { activityIdPattern, hostPlanWhere } from "@/server/plan-queries";
import { uploadImage } from "@/server/storage";

async function planInterests(form: FormData) {
  if (form.get("plan_interest_fields") !== "yes") return undefined;
  const { hasNowMode, readInterestIds } = await import("@/server/now-interests");
  const ids = readInterestIds(form.getAll("plan_interest"), 8);
  if (!ids || ids.length && await prisma.interests.count({ where: { id: { in: ids } } }) !== ids.length) return null;
  return await hasNowMode() ? ids : undefined;
}

function readPlanFields(form: FormData): PlanFormValues {
  const get = (key: string) => {
    const value = form.get(key);
    return typeof value === "string" ? value : "";
  };

  return {
    title: get("title"), description: get("description"), categoryId: get("categoryId"),
    day: get("day"), time: get("time"), venue: get("venue"), city: get("city"), country: get("country"),
    capacity: get("capacity"), audience: get("audience") as PlanFormValues["audience"], communityId: get("communityId"),
    publicPin: get("publicPin"),
    cityReceipt: get("cityReceipt"), venueReceipt: get("venueReceipt"),
    shareProviderPoint: get("shareProviderPoint") === "yes" ? "yes" : "",
  };
}

function uploadFrom(form: FormData) {
  const image = form.get("image");
  return image instanceof File && image.size > 0 ? image : null;
}

export async function publishPlanAction(_: PlanFormState, form: FormData): Promise<PlanFormState> {
  const viewer = await getCurrentUserOrRedirect();
  if (!viewer.profile?.full_name) redirect("/onboarding");
  const { values, errors, startsAt } = validatePlanForm(readPlanFields(form), new Date());
  if (!values || Object.keys(errors).length || !startsAt) return { errors, message: "Check the highlighted fields." };
  const eventId = String(form.get("businessEventId") ?? "");
  const venueId = String(form.get("businessVenueId") ?? "");
  let event: Awaited<ReturnType<typeof findPublicBusinessEvent>> = null;
  let businessVenue: Awaited<ReturnType<typeof findPublicBusinessVenue>> = null;
  if (eventId && venueId) return { message: "Link one business venue or event." };
  if (eventId || venueId) {
    try {
      if (activityIdPattern.test(eventId)) event = await findPublicBusinessEvent(eventId, viewer.id);
      if (activityIdPattern.test(venueId)) businessVenue = await findPublicBusinessVenue(venueId, viewer.id);
    } catch {
      return { message: "Could not check the linked business event. Try again." };
    }
    if ((eventId && (!event || event.start_time <= new Date())) || (venueId && !businessVenue)) {
      return { message: "The linked business venue or event is unavailable." };
    }
  }
  const venue = event?.business ?? businessVenue;
  const sameVenueCity = venue?.city === values.city && venue.country === values.country;
  if (!sameVenueCity && !checkCityInput(viewer.id, values.city, values.country, values.cityReceipt || values.venueReceipt, viewer.profile)) {
    return { errors: { city: "Choose a city from the suggestions." }, message: "Check the city." };
  }

  const image = uploadFrom(form);
  const imageError = planCoverError(image, values.audience === "public");
  if (imageError) return { errors: { image: imageError }, message: "Check the cover photo." };

  let id: string;
  try {
    const interests = await planInterests(form);
    if (interests === null) return { message: "Choose up to eight interests from the catalog." };
    const category = await prisma.activity_categories.findUnique({ where: { id: values.categoryId }, select: { id: true } });
    if (!category) return { errors: { categoryId: "Choose an available category." }, message: "Check the category." };

    if (values.communityId && !activityIdPattern.test(values.communityId)) {
      return { errors: { communityId: "Choose an available community." }, message: "Check the audience." };
    }
    const community = values.communityId ? await findCreateCommunity(viewer.id, { id: values.communityId }) : null;
    if ((values.communityId && !community) ||
        (values.audience === "community" && community?.visibility !== "PRIVATE") ||
        (community?.visibility === "PRIVATE" && values.audience !== "community")) {
      return { errors: { communityId: "Choose a community and audience you can publish to." }, message: "Check the audience." };
    }
    const pin = resolvePlanLocation(viewer.id, values,
      values.audience === "public" && community?.visibility !== "PRIVATE");
    if (pin.error) return { errors: { publicPin: pin.error }, message: "Check the public map pin." };
    if (pin.details && !await hasPublicLocationDetails()) return { message: "Public venue pinning needs the location database update. Publish with venue text, or choose a manual pin where supported." };

    const cover = image ? await uploadImage({ file: image, userId: viewer.id, kind: "post" }) : null;
    const plan = await publishPlan({
      creator_id: viewer.id,
      category_id: category.id,
      community_id: community?.id ?? null,
      title: values.title,
      description: values.description || null,
      location_text: values.venue,
      city: values.city,
      country: values.country || null,
      start_time: startsAt,
      max_participants: Number(values.capacity),
      invite_visibility: values.audience === "followers" ? "FOLLOWERS_FRIENDS" : "PUBLIC",
      image_url: cover?.url,
      image_path: cover?.path,
    }, pin.point, pin.details ?? (pin.point && await hasPublicLocationDetails()
      ? { source: "manual", verification: "host-confirmed" } : undefined), event ? { business_event_id: event.id } : businessVenue ? { business_id: businessVenue.id } : undefined, interests);
    id = plan.id;
  } catch {
    return { message: "Could not publish the plan. Check the connection or try again." };
  }

  await revalidatePlanSurfaces(id);
  redirect(`/activity/${id}?status=published`);
}

export async function editPlanAction(id: string, _: PlanFormState, form: FormData): Promise<PlanFormState> {
  const viewer = await getCurrentUserOrRedirect();
  if (!activityIdPattern.test(id)) return { message: "This plan is unavailable for management." };
  const { values, errors, startsAt } = validatePlanForm(readPlanFields(form), new Date(), undefined, true);
  if (!values || Object.keys(errors).length || !startsAt) return { errors, message: "Check the highlighted fields." };

  try {
    const interests = await planInterests(form);
    if (interests === null) return { message: "Choose up to eight interests from the catalog." };
    const plan = await prisma.activities.findFirst({
      where: { ...hostPlanWhere(viewer.id, id), status: { in: ["OPEN", "FULL"] }, start_time: { gt: new Date() } },
      select: { city: true, country: true, location_text: true, invite_visibility: true, communities: { select: { visibility: true } } },
    });
    if (!plan) return { message: "This plan is unavailable for management." };
    const publicAudience = plan.invite_visibility === "PUBLIC" && plan.communities?.visibility !== "PRIVATE";
    if (!checkCityInput(viewer.id, values.city, values.country, values.cityReceipt || values.venueReceipt, plan)) {
      return { errors: { city: "Choose a city from the suggestions." }, message: "Check the city." };
    }
    const comparablePin = publicAudience && values.publicPin && !values.shareProviderPoint
      && values.venue === (plan.location_text ?? "") && values.city === (plan.city ?? "") && values.country === (plan.country ?? "");
    const existing = comparablePin && await hasPublicPlanLocations()
      ? await prisma.activity_public_locations.findUnique({ where: { activity_id: id }, select: { longitude: true, latitude: true } }) : null;
    const unchanged = existing && values.publicPin === `${existing.longitude},${existing.latitude}`;
    const pin = unchanged ? {} : resolvePlanLocation(viewer.id, values, publicAudience);
    if (pin.error) return { errors: { publicPin: pin.error }, message: "Check the public map pin." };
    if (pin.details && !await hasPublicLocationDetails()) return { message: "Public venue pinning needs the location database update." };
    if (values.categoryId && !await prisma.activity_categories.findUnique({ where: { id: values.categoryId }, select: { id: true } })) {
      return { errors: { categoryId: "Choose an available category." }, message: "Check the category." };
    }

    const image = uploadFrom(form);
    const imageError = planCoverError(image, publicAudience);
    if (imageError) return { errors: { image: imageError }, message: "Check the cover photo." };
    const cover = image ? await uploadImage({ file: image, userId: viewer.id, kind: "post" }) : undefined;
    const result = await managePlan(viewer.id, id, {
      title: values.title, description: values.description, start_time: startsAt,
      location_text: values.venue || null, city: values.city || null, country: values.country || null,
      category_id: values.categoryId || null, max_participants: values.capacity ? Number(values.capacity) : null,
      image: cover,
      publicPin: pin.point,
      locationDetails: pin.details,
      interests,
    });
    if (result.status !== "success") return { message: result.message };
  } catch {
    return { message: "Could not save the plan. Try again." };
  }

  await revalidatePlanSurfaces(id);
  redirect(`/activity/${id}/manage?status=updated`);
}

export async function cancelPlanAction(_: InteractionState, form: FormData): Promise<InteractionState> {
  const viewer = await getCurrentUserOrRedirect();
  const activityId = String(form.get("activityId") ?? "");
  const result = await managePlan(viewer.id, activityId, null);
  if (result.status === "success") await revalidatePlanSurfaces(activityId);
  return result;
}

export async function endPlanAction(_: InteractionState, form: FormData): Promise<InteractionState> {
  const viewer = await getCurrentUserOrRedirect();
  const activityId = String(form.get("activityId") ?? "");
  const result = await managePlan(viewer.id, activityId, "end");
  if (result.status === "success") await revalidatePlanSurfaces(activityId);
  return result;
}
