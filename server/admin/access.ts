import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { ADMIN_SESSION_COOKIE, adminAuthConfig, adminLimits } from "@/lib/auth/admin-config";
import { prisma } from "@/lib/prisma";
import { recordAdminAudit } from "./audit";
import { authorization, eligibility, isFreshMfa, type StaffPermission, withinAdminSession } from "./policy";
import { adminProviderClient, readStaffIdentity, setStaffSessionCookie } from "./provider";

export async function adminSameOrigin() {
  const config = adminAuthConfig();
  return Boolean(config && (await headers()).get("origin") === config.origin);
}

export function staffSessionDigest(value: string | undefined) {
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? createHash("sha256").update(value).digest("hex") : null;
}

export async function lockStaff(db: Prisma.TransactionClient) {
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('irl-admin-staff-v1'))`;
}

const staffSelect = {
  id: true, auth_user_id: true, role: true, status: true, mfa_setup_at: true, recovery_pending: true, recovery_until: true,
  invitations: { where: { accepted_at: null, revoked_at: null },
    orderBy: { created_at: "desc" }, take: 1, select: { id: true, expires_at: true, accepted_at: true, revoked_at: true } },
  factors: { where: { revoked_at: null }, select: { id: true } },
} as const satisfies Prisma.admin_staffSelect;

async function findStaff(db: Prisma.TransactionClient, subject: string) {
  return db.admin_staff.findUnique({ where: { auth_user_id: subject }, select: staffSelect });
}

type Staff = NonNullable<Awaited<ReturnType<typeof findStaff>>>;
type Identity = NonNullable<Awaited<ReturnType<typeof readStaffIdentity>>>;

export async function providerSessionIsActive(db: Prisma.TransactionClient, subject: string, providerSession: string, now: Date) {
  const [row] = await db.$queryRaw<{ active: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM auth.sessions AS s
      JOIN auth.users AS u ON u.id = s.user_id
      WHERE s.id = ${providerSession}::uuid AND s.user_id = ${subject}::uuid
        AND (s.not_after IS NULL OR s.not_after > ${now})
        AND (u.banned_until IS NULL OR u.banned_until <= ${now}) AND u.deleted_at IS NULL
        AND u.email_confirmed_at IS NOT NULL
    ) AS active
  `;
  return row?.active === true;
}

export async function openStaffAdmission(identity: Identity, now = new Date()) {
  const token = randomBytes(32).toString("base64url");
  const id = staffSessionDigest(token);
  if (!id || identity.aal !== "aal1") return false;
  const admitted = await prisma.$transaction(async (tx) => {
    await lockStaff(tx);
    const staff = await findStaff(tx, identity.userId);
    if (!staff || !eligibility(staff, staff.invitations[0] ?? null, now) ||
        !await providerSessionIsActive(tx, identity.userId, identity.providerSession, now)) {
      await recordAdminAudit(tx, { actor: staff?.id, action: "PASSWORD_SIGN_IN", result: "DENIED" });
      return false;
    }
    await tx.admin_sessions.create({ data: {
      id, staff_id: staff.id, provider_session_id: identity.providerSession, created_at: now, last_seen_at: now,
    }, select: { id: true } });
    await recordAdminAudit(tx, { actor: staff.id, action: "PASSWORD_SIGN_IN", result: "SUCCESS" });
    return true;
  });
  if (admitted) await setStaffSessionCookie(token);
  return admitted;
}

export async function staffAuthentication(now = new Date()) {
  if (!adminAuthConfig()) return null;
  const id = staffSessionDigest((await cookies()).get(ADMIN_SESSION_COOKIE)?.value);
  if (!id) return null;
  try {
    const session = await prisma.admin_sessions.findUnique({ where: { id } });
    if (!session || !withinAdminSession(session, adminLimits, now)) return null;
    const client = await adminProviderClient();
    if (!client) return null;
    const identity = await readStaffIdentity(client, now);
    if (!identity || session.provider_session_id !== identity.providerSession) return null;
    const staff = await findStaff(prisma, identity.userId);
    if (!staff || staff.id !== session.staff_id || !eligibility(staff, staff.invitations[0] ?? null, now) ||
      !await providerSessionIsActive(prisma, identity.userId, identity.providerSession, now)) return null;
    const approvedIds = new Set(staff.factors.map(({ id }) => id));
    const verified = identity.factors.filter(({ status }) => status === "verified");
    const initialSetup = !staff.mfa_setup_at || staff.recovery_pending;
    const choices = initialSetup ? verified : verified.filter(({ id }) => approvedIds.has(id));
    const verifiedFactor = Boolean(session.mfa_at && choices.some(({ id }) => id === session.factor_id));
    return { client, session, staff, identity, choices, initialSetup, verifiedFactor };
  } catch {
    return null;
  }
}

export type StaffAuthentication = NonNullable<Awaited<ReturnType<typeof staffAuthentication>>>;

export function authorized(auth: StaffAuthentication, permission: StaffPermission, fresh = false, now = new Date()) {
  return authorization(auth.staff.role, auth.staff.status, auth.staff.recovery_pending,
    auth.identity.aal, auth.verifiedFactor, permission) &&
    (!fresh || isFreshMfa(auth.session.mfa_at, now, adminLimits.fresh));
}

export async function readAdminAccess(permission: StaffPermission, fresh = false) {
  const auth = await staffAuthentication();
  if (!auth || !authorized(auth, permission, fresh)) return null;
  return auth;
}

export async function recheckPrivileged(tx: Prisma.TransactionClient, proof: StaffAuthentication, permission: StaffPermission, fresh: boolean, now = new Date()) {
  const [staff, session] = await Promise.all([
    findStaff(tx, proof.identity.userId), tx.admin_sessions.findUnique({ where: { id: proof.session.id } }),
  ]);
  if (!staff || !session || staff.id !== session.staff_id || !withinAdminSession(session, adminLimits, now) ||
    session.provider_session_id !== proof.identity.providerSession ||
    !proof.identity.factors.some(({ id, status }) => id === session.factor_id && status === "verified") ||
    !staff.factors.some(({ id }) => id === session.factor_id) ||
    !authorization(staff.role, staff.status, staff.recovery_pending, proof.identity.aal, Boolean(session.mfa_at), permission) ||
    (fresh && !isFreshMfa(session.mfa_at, now, adminLimits.fresh))) return null;
  return await providerSessionIsActive(tx, proof.identity.userId, proof.identity.providerSession, now) ? { staff, session } : null;
}

export async function requireAdminPage(permission: StaffPermission) {
  if (!adminAuthConfig()) notFound();
  const now = new Date();
  const auth = await staffAuthentication(now);
  if (!auth) redirect("/admin/login");
  if (!authorized(auth, "portal.read")) {
    if (auth.choices.length) redirect("/admin/mfa/verify");
    if (auth.initialSetup && !auth.identity.factors.some(({ status }) => status === "verified")) redirect("/admin/mfa/setup");
    redirect("/admin/mfa/verify");
  }
  if (!authorized(auth, permission)) notFound();
  // Ordinary page visits can refresh inactivity. Prefetch is disabled in admin navigation.
  if (now.getTime() - auth.session.last_seen_at.getTime() >= 30_000) {
    const touched = await prisma.admin_sessions.updateMany({
      where: { id: auth.session.id, revoked_at: null, last_seen_at: auth.session.last_seen_at }, data: { last_seen_at: now },
    });
    if (!touched.count && await prisma.admin_sessions.count({ where: { id: auth.session.id, revoked_at: null } }) === 0) redirect("/admin/login");
  }
  return auth;
}

export async function recheckAdmission(tx: Prisma.TransactionClient, proof: StaffAuthentication, now: Date) {
  const [staff, session] = await Promise.all([
    findStaff(tx, proof.identity.userId), tx.admin_sessions.findUnique({ where: { id: proof.session.id } }),
  ]);
  if (!staff || !session || staff.id !== session.staff_id || session.provider_session_id !== proof.identity.providerSession ||
    !withinAdminSession(session, adminLimits, now) || !eligibility(staff, invitationFor(staff), now) ||
    !await providerSessionIsActive(tx, proof.identity.userId, proof.identity.providerSession, now)) return null;
  return { staff, session };
}

export function invitationFor(staff: Staff) {
  return staff.invitations[0] ?? null;
}
