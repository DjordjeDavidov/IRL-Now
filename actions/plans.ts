"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { planCoverError, validatePlanForm, type PlanFormState, type PlanFormValues } from "@/lib/plans";
import type { InteractionState } from "@/lib/interaction-state";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { findCreateCommunity } from "@/server/create-queries";
import { managePlan, publishPlan, revalidatePlanSurfaces } from "@/server/plan-mutations";
import { activityIdPattern, hostPlanWhere } from "@/server/plan-queries";
import { uploadImage } from "@/server/storage";

function readPlanFields(form: FormData): PlanFormValues {
  const get = (key: string) => {
    const value = form.get(key);
    return typeof value === "string" ? value : "";
  };

  return {
    title: get("title"), description: get("description"), categoryId: get("categoryId"),
    day: get("day"), time: get("time"), venue: get("venue"), city: get("city"), country: get("country"),
    capacity: get("capacity"), audience: get("audience") as PlanFormValues["audience"], communityId: get("communityId"),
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

  const image = uploadFrom(form);
  const imageError = planCoverError(image, values.audience === "public");
  if (imageError) return { errors: { image: imageError }, message: "Check the cover photo." };

  let id: string;
  try {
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
    });
    id = plan.id;
  } catch {
    return { message: "Could not publish the plan. Check the connection or try again." };
  }

  revalidatePlanSurfaces(id);
  redirect(`/activity/${id}?status=published`);
}

export async function editPlanAction(id: string, _: PlanFormState, form: FormData): Promise<PlanFormState> {
  const viewer = await getCurrentUserOrRedirect();
  if (!activityIdPattern.test(id)) return { message: "This plan is unavailable for management." };
  const { values, errors, startsAt } = validatePlanForm(readPlanFields(form), new Date(), undefined, true);
  if (!values || Object.keys(errors).length || !startsAt) return { errors, message: "Check the highlighted fields." };

  try {
    const plan = await prisma.activities.findFirst({
      where: { ...hostPlanWhere(viewer.id, id), status: { in: ["OPEN", "FULL"] }, start_time: { gt: new Date() } },
      select: { invite_visibility: true, communities: { select: { visibility: true } } },
    });
    if (!plan) return { message: "This plan is unavailable for management." };
    if (values.categoryId && !await prisma.activity_categories.findUnique({ where: { id: values.categoryId }, select: { id: true } })) {
      return { errors: { categoryId: "Choose an available category." }, message: "Check the category." };
    }

    const image = uploadFrom(form);
    const imageError = planCoverError(image, plan.invite_visibility === "PUBLIC" && plan.communities?.visibility !== "PRIVATE");
    if (imageError) return { errors: { image: imageError }, message: "Check the cover photo." };
    const cover = image ? await uploadImage({ file: image, userId: viewer.id, kind: "post" }) : undefined;
    const result = await managePlan(viewer.id, id, {
      title: values.title, description: values.description, start_time: startsAt,
      location_text: values.venue || null, city: values.city || null, country: values.country || null,
      category_id: values.categoryId || null, max_participants: values.capacity ? Number(values.capacity) : null,
      image: cover,
    });
    if (result.status !== "success") return { message: result.message };
  } catch {
    return { message: "Could not save the plan. Try again." };
  }

  revalidatePlanSurfaces(id);
  redirect(`/activity/${id}/manage?status=updated`);
}

export async function cancelPlanAction(_: InteractionState, form: FormData): Promise<InteractionState> {
  const viewer = await getCurrentUserOrRedirect();
  const activityId = String(form.get("activityId") ?? "");
  const result = await managePlan(viewer.id, activityId, null);
  if (result.status === "success") revalidatePlanSurfaces(activityId);
  return result;
}
