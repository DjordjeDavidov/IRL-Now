import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { visibleActivityWhere } from "@/server/content-access";
import type { InteractionState } from "@/lib/interaction-state";
import { conflictsWithNowGroup } from "@/server/now-commitments";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function inLockedActivity<T>(activityId: string, operation: (tx: Prisma.TransactionClient) => Promise<T>) {
  return prisma.$transaction(async (tx) => {
    // Join, leave, edit and cancellation serialize on the same activity row.
    await tx.$queryRaw`SELECT id FROM activities WHERE id = ${activityId}::uuid FOR UPDATE`;
    return operation(tx);
  }, { isolationLevel: "ReadCommitted" });
}

export async function changeActivityParticipation(
  viewerId: string, activityId: string, intent: "join" | "leave",
): Promise<InteractionState> {
  const unavailable = { status: "error", message: "This plan is no longer available." } as const;
  if (activityId.length !== 36 || !UUID.test(activityId)) return unavailable;

  try {
    return await inLockedActivity(activityId, async (tx): Promise<InteractionState> => {
      const activity = await tx.activities.findFirst({
        where: { id: activityId, ...visibleActivityWhere(viewerId) },
        select: {
          creator_id: true, max_participants: true, start_time: true, status: true,
          activity_participants: { where: { user_id: viewerId }, select: { user_id: true } },
          _count: { select: { activity_participants: true } },
        },
      });
      if (!activity) return unavailable;

      const count = activity._count.activity_participants;
      const isCreator = activity.creator_id === viewerId;
      const hasJoined = activity.activity_participants.length > 0;
      if (intent === "join") {
        if (isCreator || hasJoined) return { status: "error", message: "You already joined this plan." };
        if (activity.status === "CANCELLED" || activity.status === "COMPLETED" || activity.start_time.getTime() <= Date.now()) {
          return { status: "error", message: "This plan is closed." };
        }
        if (activity.status === "FULL" || (activity.max_participants !== null && count >= activity.max_participants)) {
          return { status: "error", message: "This plan is already full." };
        }
        if (await conflictsWithNowGroup(tx, viewerId, activity.start_time)) {
          return { status: "error", message: "This overlaps a Smart Invite you already accepted." };
        }
        await tx.activity_participants.create({ data: { activity_id: activityId, user_id: viewerId } });
        if (activity.max_participants !== null && count + 1 >= activity.max_participants) {
          await tx.activities.update({ where: { id: activityId }, data: { status: "FULL" } });
        }
        return { status: "success", message: "You joined the plan." };
      }

      if (isCreator) return { status: "error", message: "Creators cannot leave their own plan." };
      if (activity.status === "CANCELLED" || activity.status === "COMPLETED" || activity.start_time.getTime() <= Date.now()) {
        return { status: "error", message: "This plan is closed." };
      }
      if (!hasJoined) return { status: "error", message: "You have not joined this plan." };
      await tx.activity_participants.delete({ where: { activity_id_user_id: { activity_id: activityId, user_id: viewerId } } });
      if (activity.status === "FULL" && (activity.max_participants === null || count - 1 < activity.max_participants)) {
        await tx.activities.update({ where: { id: activityId }, data: { status: "OPEN" } });
      }
      return { status: "success", message: "You left the plan." };
    });
  } catch {
    return { status: "error", message: "Could not update your participation. Try again." };
  }
}
