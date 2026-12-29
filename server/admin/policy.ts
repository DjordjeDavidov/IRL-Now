export const roles = ["OWNER", "MODERATOR", "SUPPORT", "ANALYST", "BUSINESS_MANAGER", "FINANCE_MANAGER", "CONTENT_MANAGER"] as const;
export type StaffRole = (typeof roles)[number];

export const staffRoleLabel: Record<StaffRole, string> = {
  OWNER: "Owner / Super Admin",
  MODERATOR: "Moderator",
  SUPPORT: "Customer Support",
  ANALYST: "Analyst",
  BUSINESS_MANAGER: "Business / Campaign Manager",
  FINANCE_MANAGER: "Finance Manager",
  CONTENT_MANAGER: "Content Manager",
};

const base = ["portal.read", "security.self"] as const;
const rolePermissions = {
  OWNER: ["staff.read", "staff.manage", "audit.read", "moderation.review", "support.read", "analytics.read", "campaign.review", "finance.read", "content.manage"],
  MODERATOR: ["moderation.review"],
  SUPPORT: ["support.read"],
  ANALYST: ["analytics.read"],
  BUSINESS_MANAGER: ["campaign.review"],
  FINANCE_MANAGER: ["finance.read"],
  CONTENT_MANAGER: ["content.manage"],
} as const satisfies Record<StaffRole, readonly string[]>;

export type StaffPermission = typeof base[number] | (typeof rolePermissions)[StaffRole][number];

export function isStaffRole(value: string): value is StaffRole {
  return roles.some((role) => role === value);
}

export function canStaff(role: string, capability: StaffPermission) {
  if (!isStaffRole(role)) return false;
  const permissions: readonly string[] = [...base, ...rolePermissions[role]];
  return permissions.includes(capability);
}

export const managementReasons = ["TEAM_CHANGE", "ACCESS_REVIEW", "SECURITY_RESPONSE"] as const;
export type ManagementReason = (typeof managementReasons)[number];

export function eligibility(staff: { status: string; role: string; recovery_pending: boolean; recovery_until: Date | null },
  invitation: { expires_at: Date; accepted_at: Date | null; revoked_at: Date | null } | null, now: Date) {
  if (!isStaffRole(staff.role) || (staff.recovery_pending && (!staff.recovery_until || staff.recovery_until <= now))) return false;
  return staff.status === "ACTIVE" || (staff.status === "PENDING" && Boolean(invitation &&
    invitation.expires_at > now && !invitation.accepted_at && !invitation.revoked_at));
}

export function withinAdminSession(session: {
  created_at: Date; last_seen_at: Date; mfa_at: Date | null; revoked_at: Date | null;
}, limits: { idle: number; absolute: number; pending: number }, now: Date) {
  if (session.revoked_at || session.created_at > now || session.last_seen_at > now) return false;
  const age = (now.getTime() - session.created_at.getTime()) / 1000;
  if (!session.mfa_at) return age < Math.min(limits.absolute, limits.pending);
  return age < limits.absolute && now.getTime() - session.last_seen_at.getTime() < limits.idle * 1000;
}

export function isFreshMfa(mfa: Date | null, now: Date, seconds: number) {
  return Boolean(mfa && mfa <= now && now.getTime() - mfa.getTime() < seconds * 1000);
}

export function authorization(role: string, status: string, recovery: boolean, aal: string | null,
  verifiedFactor: boolean, capability: StaffPermission) {
  return status === "ACTIVE" && !recovery && aal === "aal2" && verifiedFactor && canStaff(role, capability);
}
