import "server-only";

import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import type { InteractionState } from "@/lib/interaction-state";
import { planCapacityStatus } from "@/lib/plans";
import { activityIdPattern, hostPlanWhere } from "@/server/plan-queries";
import { inLockedActivity } from "@/server/activity-participation";

type ActivityData = Omit<Prisma.activitiesUncheckedCreateInput, "activity_participants">;

export function activityWithHost(data: ActivityData) {
  return {
    ...data,
    status: planCapacityStatus(data.max_participants ?? null, 1),
    activity_participants: { create: { user_id: data.creator_id } },
  };
}

export function publishPlan(data: ActivityData) {
  return prisma.activities.create({
    data: {
      ...activityWithHost(data),
      posts: {
        create: {
          author_id: data.creator_id,
          community_id: data.community_id,
          post_type: "ACTIVITY_POST",
          invite_visibility: data.invite_visibility,
          title: data.title,
          content: data.description ?? "",
          location_text: data.location_text,
          starts_at: data.start_time,
          max_participants: data.max_participants,
          image_url: data.image_url,
          image_path: data.image_path,
        },
      },
    },
    select: { id: true },
  });
}

export type PlanChanges = {
  title: string;
  description: string;
  location_text: string | null;
  start_time: Date;
  category_id?: string | null;
  city?: string | null;
  country?: string | null;
  max_participants?: number | null;
  image?: { url: string; path: string };
};

const unavailable = { status: "error", message: "This plan is unavailable for management." } as const;

export async function managePlan(viewerId: string, id: string, changes: PlanChanges | null): Promise<InteractionState> {
  if (!activityIdPattern.test(id)) return unavailable;

  try {
    return await inLockedActivity(id, async (tx) => {
      const plan = await tx.activities.findFirst({
        where: hostPlanWhere(viewerId, id),
        select: {
          status: true,
          start_time: true,
          max_participants: true,
          invite_visibility: true,
          communities: { select: { visibility: true } },
          _count: { select: { activity_participants: true } },
        },
      });

      if (!plan) return unavailable;
      if (plan.status === "CANCELLED" || plan.status === "COMPLETED" || plan.start_time.getTime() <= Date.now()) {
        return { status: "error", message: "Only upcoming plans can be changed." };
      }
      if (!changes) {
        await tx.activities.update({ where: { id }, data: { status: "CANCELLED" } });
        return { status: "success", message: "Plan cancelled." };
      }
      if (!Number.isFinite(changes.start_time.getTime()) || changes.start_time.getTime() <= Date.now()) {
        return { status: "error", message: "Choose a start time in the future." };
      }

      const { image, ...fields } = changes;
      if (image && (plan.invite_visibility !== "PUBLIC" || plan.communities?.visibility === "PRIVATE")) return unavailable;

      const capacity = fields.max_participants === undefined ? plan.max_participants : fields.max_participants;
      const count = plan._count.activity_participants;
      if (capacity !== null && capacity < count) {
        return { status: "error", message: `Capacity cannot be lower than the ${count} confirmed participants.` };
      }

      const cover = image ? { image_url: image.url, image_path: image.path } : {};
      await tx.activities.update({
        where: { id },
        data: { ...fields, ...cover, status: planCapacityStatus(capacity, count) },
      });
      await tx.posts.updateMany({
        where: { activity_id: id, author_id: viewerId, post_type: { in: ["ACTIVITY_POST", "INVITE_POST"] } },
        data: {
          title: fields.title,
          content: fields.description,
          starts_at: fields.start_time,
          location_text: fields.location_text,
          max_participants: capacity,
          ...cover,
        },
      });
      return { status: "success", message: "Plan updated." };
    });
  } catch {
    return { status: "error", message: "Could not update the plan. Try again." };
  }
}

export function revalidatePlanSurfaces(id: string) {
  for (const path of ["/home", "/activity", "/my-plans", "/explore", "/profile"]) revalidatePath(path);
  revalidatePath(`/activity/${id}`);
  revalidatePath(`/activity/${id}/manage`);
  revalidatePath(`/activity/${id}/edit`);
  revalidatePath("/communities/[slug]", "page");
  revalidatePath("/profile/[username]", "page");
  revalidatePath("/posts/[id]", "page");
}
