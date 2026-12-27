import "server-only";

import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import type { InteractionState } from "@/lib/interaction-state";
import { planCapacityStatus } from "@/lib/plans";
import { activityIdPattern, hostPlanWhere } from "@/server/plan-queries";
import { inLockedActivity } from "@/server/activity-participation";
import { hasPublicLocationDetails, hasPublicPlanLocations } from "@/server/activity-map-config";
import type { Coordinates } from "@/lib/discover";
import type { PublicLocationDetails } from "@/lib/location";
import { invalidateDiscoverMap } from "@/server/discover-map-invalidation";

type ActivityData = Omit<Prisma.activitiesUncheckedCreateInput, "activity_participants" | "activity_public_locations" | "activity_business_links">;

export function activityWithHost(data: ActivityData) {
  return {
    ...data,
    status: planCapacityStatus(data.max_participants ?? null, 1),
    activity_participants: { create: { user_id: data.creator_id } },
  };
}

export function publishPlan(data: ActivityData, publicPin?: Coordinates | null, details?: PublicLocationDetails,
  businessLink?: { business_event_id: string } | { business_id: string }, interests?: string[]) {
  return prisma.activities.create({
    data: {
      ...activityWithHost(data),
      ...(businessLink && { activity_business_links: { create: businessLink } }),
      ...(interests?.length && { now_plan_interests: { create: interests.map((interest_id) => ({ interest_id })) } }),
      ...(publicPin && { activity_public_locations: { create: { ...publicPin, ...(details && { location_details: details }) } } }),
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
  publicPin?: Coordinates | null;
  locationDetails?: PublicLocationDetails;
  interests?: string[];
};

const unavailable = { status: "error", message: "This plan is unavailable for management." } as const;

export async function managePlan(viewerId: string, id: string, changes: PlanChanges | "end" | null): Promise<InteractionState> {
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
          location_text: true,
          city: true,
          country: true,
          communities: { select: { visibility: true } },
          _count: { select: { activity_participants: true } },
        },
      });

      if (!plan) return unavailable;
      if (plan.status === "CANCELLED" || plan.status === "COMPLETED") return unavailable;
      if (changes === "end") {
        if (plan.start_time.getTime() > Date.now()) return { status: "error", message: "The plan hasn't started yet." };
        await tx.activities.update({ where: { id }, data: { status: "COMPLETED" } });
        return { status: "success", message: "Plan ended. Plan Chat is now read-only." };
      }
      if (changes && plan.start_time.getTime() <= Date.now()) {
        return { status: "error", message: "Only upcoming plans can be changed." };
      }
      if (!changes) {
        await tx.activities.update({ where: { id }, data: { status: "CANCELLED" } });
        return { status: "success", message: "Plan cancelled." };
      }
      if (!Number.isFinite(changes.start_time.getTime()) || changes.start_time.getTime() <= Date.now()) {
        return { status: "error", message: "Choose a start time in the future." };
      }

      const { image, publicPin, locationDetails, interests, ...fields } = changes;
      if ((image || publicPin) && (plan.invite_visibility !== "PUBLIC" || plan.communities?.visibility === "PRIVATE")) return unavailable;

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
      if (interests) {
        const { savePlanInterests } = await import("@/server/now-interests");
        await savePlanInterests(tx, id, interests);
      }
      if (publicPin) {
        const details = locationDetails ?? { source: "manual", verification: "host-confirmed" };
        const pin = { ...publicPin, ...(await hasPublicLocationDetails(tx) && { location_details: details }) };
        await tx.activity_public_locations.upsert({
          where: { activity_id: id }, create: { activity_id: id, ...pin }, update: pin, select: { activity_id: true },
        });
      } else if ((publicPin === null || fields.location_text !== plan.location_text
        || (fields.city !== undefined && fields.city !== plan.city) || (fields.country !== undefined && fields.country !== plan.country))
        && await hasPublicPlanLocations(tx)) {
        await tx.activity_public_locations.deleteMany({ where: { activity_id: id } });
      }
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

export async function revalidatePlanSurfaces(id: string) {
  await invalidateDiscoverMap();
  for (const path of ["/home", "/activity", "/my-plans", "/explore", "/profile"]) revalidatePath(path);
  revalidatePath(`/activity/${id}`);
  revalidatePath(`/activity/${id}/manage`);
  revalidatePath(`/activity/${id}/edit`);
  revalidatePath(`/chats/plan/${id}`);
  revalidatePath("/now");
  revalidatePath("/communities/[slug]", "page");
  revalidatePath("/profile/[username]", "page");
  revalidatePath("/posts/[id]", "page");
}
