"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { connectionOperations, connectionPair, type ConnectionOperation } from "@/lib/connections";
import type { InteractionState } from "@/lib/interaction-state";
import { prisma } from "@/lib/prisma";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { changeConnection } from "@/server/connections";
import { visibleProfileWhere } from "@/server/content-access";
import { invalidateDiscoverMap } from "@/server/discover-map-invalidation";
import { activityIdPattern } from "@/server/plan-queries";
import { hasConnectionTables } from "@/server/sprint-five";

export async function connectionAction(_: InteractionState, form: FormData): Promise<InteractionState> {
  const viewer = await getCurrentUserOrRedirect();
  const id = String(form.get("userId") ?? "").toLowerCase();
  const operation = String(form.get("operation") ?? "") as ConnectionOperation;
  if (!viewer.profile?.full_name) return { status: "error", message: "Create a personal profile to manage connections." };
  if (!activityIdPattern.test(id) || id === viewer.id || !connectionOperations.includes(operation)) {
    return { status: "error", message: "This connection action is unavailable." };
  }
  try {
    if (!await changeConnection(viewer.id, id, operation)) {
      return { status: "error", message: "The connection has changed or is unavailable. Refresh and try again." };
    }
  } catch {
    return { status: "error", message: "Could not update the connection. Try again." };
  }
  revalidatePath("/profile", "layout");
  revalidatePath("/activity");
  revalidatePath("/home");
  revalidatePath("/explore");
  return { status: "success", message: operation === "request" ? "Request sent." : "Connection updated." };
}

export async function profileSafetyAction(_: InteractionState, form: FormData): Promise<InteractionState> {
  const viewer = await getCurrentUserOrRedirect();
  const id = String(form.get("userId") ?? "").toLowerCase();
  const operation = form.get("operation");
  if (!activityIdPattern.test(id) || id === viewer.id || (operation !== "block" && operation !== "report")) {
    return { status: "error", message: "This action is unavailable." };
  }
  const reason = String(form.get("reason") ?? "").trim();
  if (operation === "report" && (reason.length < 5 || reason.length > 500)) {
    return { status: "error", message: "Describe the issue in 5 to 500 characters." };
  }
  try {
    const target = await prisma.users.findFirst({ where: { id, AND: [visibleProfileWhere(viewer.id)] }, select: { id: true } });
    if (!target) return { status: "error", message: "This profile is unavailable." };
    if (operation === "report") {
      await prisma.reports.create({ data: { target_type: "USER", target_user_id: id, reporter_id: viewer.id, reason } });
      return { status: "success", message: "Report submitted." };
    }
    const hasConnections = await hasConnectionTables();
    const pair = connectionPair(viewer.id, id);
    await prisma.$transaction(async (tx) => {
      const key = `connection:${pair.user_low_id}:${pair.user_high_id}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
      await tx.blocks.createMany({ data: [{ blocker_id: viewer.id, blocked_id: id }], skipDuplicates: true });
      if (hasConnections) await tx.connections.deleteMany({ where: pair });
    });
  } catch {
    return { status: "error", message: "Could not complete this action. Try again." };
  }
  await invalidateDiscoverMap();
  revalidatePath("/home");
  revalidatePath("/explore");
  redirect("/profile/connections");
}
