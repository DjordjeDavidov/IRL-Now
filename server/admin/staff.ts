import "server-only";

import { prisma } from "@/lib/prisma";
import { adminLimits } from "@/lib/auth/admin-config";
import { lockStaff, recheckPrivileged, type StaffAuthentication } from "./access";
import { recordAdminAudit, type AdminAuditReason } from "./audit";
import { type ManagementReason, type StaffRole } from "./policy";

type Change = {
  operation: "invite"; authUser: string; role: StaffRole; reason: ManagementReason;
} | {
  operation: "role" | "suspend" | "revoke" | "restore" | "cancel"; staffId: string; role: StaffRole; reason: ManagementReason;
};

const actions = {
  invite: "INVITE_STAFF", role: "CHANGE_ROLE", suspend: "SUSPEND_STAFF",
  revoke: "REVOKE_STAFF", restore: "RESTORE_STAFF", cancel: "CANCEL_INVITE",
} as const;

export function changeStaff(proof: StaffAuthentication, input: Change, now = new Date()) {
  return prisma.$transaction(async (tx) => {
    await lockStaff(tx);
    const current = await recheckPrivileged(tx, proof, "staff.manage", true, now);
    if (!current) return "fresh-required";
    const actor = current.staff;
    const action = actions[input.operation];
    const target = input.operation === "invite"
      ? await tx.admin_staff.findUnique({ where: { auth_user_id: input.authUser } })
      : await tx.admin_staff.findUnique({ where: { id: input.staffId } });
    async function deny(reason: AdminAuditReason) {
      await recordAdminAudit(tx, { actor: actor.id, target: target?.id, action, reason, result: "DENIED" });
      return reason;
    }
    if (actor.id === target?.id) return deny("SELF_CHANGE");
    if (input.operation === "invite") {
      const [verified] = await tx.$queryRaw<{ valid: boolean }[]>`
        SELECT EXISTS (SELECT 1 FROM auth.users WHERE id = ${input.authUser}::uuid
          AND email_confirmed_at IS NOT NULL AND NOT is_anonymous AND deleted_at IS NULL
          AND (banned_until IS NULL OR banned_until <= ${now})) AS valid
      `;
      if (!verified?.valid || (target && !["REVOKED", "PENDING"].includes(target.status))) return deny("TARGET_UNAVAILABLE");
      const staff = target
        ? await tx.admin_staff.update({ where: { id: target.id }, data: { role: input.role, status: "PENDING" } })
        : await tx.admin_staff.create({ data: { auth_user_id: input.authUser, role: input.role, status: "PENDING" } });
      await tx.admin_invitations.updateMany({ where: { staff_id: staff.id, accepted_at: null, revoked_at: null }, data: { revoked_at: now } });
      await tx.admin_sessions.updateMany({ where: { staff_id: staff.id, revoked_at: null }, data: { revoked_at: now } });
      await tx.admin_invitations.create({ data: { staff_id: staff.id, invited_by: actor.id, expires_at: new Date(now.getTime() + adminLimits.invite * 1000) } });
      await recordAdminAudit(tx, { actor: actor.id, target: staff.id, action, reason: input.reason, result: "SUCCESS" });
      return "applied";
    }
    if (!target) return deny("TARGET_UNAVAILABLE");
    const { operation } = input;
    const valid = operation === "restore" ? target.status === "SUSPENDED"
      : operation === "cancel" ? target.status === "PENDING"
      : operation === "revoke" ? ["ACTIVE", "SUSPENDED"].includes(target.status) : target.status === "ACTIVE";
    if (!valid) return deny("TARGET_UNAVAILABLE");
    const status = operation === "restore" ? "ACTIVE" : operation === "suspend" ? "SUSPENDED"
      : operation === "revoke" || operation === "cancel" ? "REVOKED" : target.status;
    const role = operation === "role" ? input.role : target.role;
    if (target.role === "OWNER" && target.status === "ACTIVE" && (role !== "OWNER" || status !== "ACTIVE") &&
      await tx.admin_staff.count({ where: { id: { not: target.id }, status: "ACTIVE", role: "OWNER", recovery_pending: false } }) === 0) {
      return deny("LAST_OWNER");
    }
    if (target.status === status && target.role === role) return "applied";
    await tx.admin_staff.update({ where: { id: target.id }, data: { status, role } });
    await tx.admin_sessions.updateMany({ where: { staff_id: target.id, revoked_at: null }, data: { revoked_at: now } });
    if (operation === "cancel" || operation === "revoke") {
      await tx.admin_invitations.updateMany({ where: { staff_id: target.id, accepted_at: null, revoked_at: null }, data: { revoked_at: now } });
    }
    await recordAdminAudit(tx, { actor: actor.id, target: target.id, action, reason: input.reason, result: "SUCCESS" });
    return "applied";
  });
}

export async function staffDirectory(proof: StaffAuthentication) {
  return prisma.$transaction(async (tx) => {
    if (!await recheckPrivileged(tx, proof, "staff.read", false)) return null;
    return tx.admin_staff.findMany({ select: { id: true, role: true, auth_user_id: true, status: true, recovery_pending: true,
      created_at: true, invitations: { where: { accepted_at: null, revoked_at: null }, orderBy: { created_at: "desc" },
        take: 1, select: { expires_at: true } } }, orderBy: [{ created_at: "asc" }, { id: "asc" }] });
  });
}

export async function recentAdminAudit(proof: StaffAuthentication) {
  return prisma.$transaction(async (tx) => {
    if (!await recheckPrivileged(tx, proof, "audit.read", false)) return null;
    return tx.admin_audit_events.findMany({
      select: { id: true, actor_staff_id: true, target_staff_id: true, action: true, reason: true, result: true, created_at: true },
      orderBy: [{ created_at: "desc" }, { id: "desc" }], take: 80,
    });
  });
}
