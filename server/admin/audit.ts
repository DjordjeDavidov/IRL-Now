import "server-only";

import type { Prisma } from "@prisma/client";
import type { ManagementReason } from "./policy";

export type AdminAuditAction =
  | "PASSWORD_SIGN_IN" | "TOTP_ENROLLMENT" | "TOTP_VERIFY" | "TOTP_REMOVAL"
  | "INVITE_STAFF" | "ACCEPT_INVITE" | "CANCEL_INVITE" | "CHANGE_ROLE" | "SUSPEND_STAFF" | "REVOKE_STAFF"
  | "RESTORE_STAFF" | "SIGN_OUT" | "REVOKE_SESSIONS";

export type AdminAuditReason = ManagementReason | "SELF_CHANGE" | "TARGET_UNAVAILABLE" | "LAST_OWNER" | "PROVIDER_UNAVAILABLE";

export function recordAdminAudit(db: Pick<Prisma.TransactionClient, "admin_audit_events">, input: {
  actor?: string; target?: string; action: AdminAuditAction; result: "SUCCESS" | "DENIED" | "FAILED"; reason?: AdminAuditReason;
}) {
  return db.admin_audit_events.create({
    data: { actor_staff_id: input.actor, target_staff_id: input.target,
      action: input.action, result: input.result, reason: input.reason },
    select: { id: true },
  });
}
