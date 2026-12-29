import "server-only";

import sharp from "sharp";
import { adminLimits } from "@/lib/auth/admin-config";
import { prisma } from "@/lib/prisma";
import { invitationFor, lockStaff, providerSessionIsActive, recheckAdmission, recheckPrivileged, type StaffAuthentication } from "./access";
import { recordAdminAudit } from "./audit";
import { readStaffIdentity } from "./provider";

const factorLabel = "IRL Now Staff";
const retryDelay = 10_000;
type EnrollmentMode = "initial" | "backup";

export async function renderAuthenticatorQr(encoded: string) {
  const prefix = "data:image/svg+xml;utf-8,";
  const body = encoded.startsWith(prefix) ? encoded.slice(prefix.length) : encoded;
  if (Buffer.byteLength(body) > 1_048_576) throw new Error("Invalid authenticator graphic");
  const document = body.trimStart().startsWith("<") ? body : decodeURIComponent(body);
  // GoTrue's QR can be a large SVG document beginning with an XML prologue.
  // Only pass the SVG root and its contents to the rasterizer.
  const root = document.search(/<svg(?:\s|>)/);
  if (root < 0 || root > 2048) throw new Error("Invalid authenticator graphic");
  const svg = document.slice(root);
  if (/<!DOCTYPE|<!ENTITY/i.test(svg)) throw new Error("Invalid authenticator graphic");
  return sharp(Buffer.from(svg), { limitInputPixels: 1_000_000 }).png().toBuffer();
}

export async function startTotpEnrollment(proof: StaffAuthentication, mode: EnrollmentMode, now = new Date()) {
  const admitted = await prisma.$transaction(async (tx) => {
    await lockStaff(tx);
    const current = mode === "backup"
      ? await recheckPrivileged(tx, proof, "security.self", true, now) : await recheckAdmission(tx, proof, now);
    if (!current) return null;
    const { staff, session } = current;
    if (mode === "initial" && ((staff.mfa_setup_at && !staff.recovery_pending) ||
      proof.identity.factors.some(({ status }) => status === "verified"))) return null;
    if (mode === "backup" && staff.factors.length >= adminLimits.factorLimit) return null;
    if (session.enrollment_started_at && now.getTime() - session.enrollment_started_at.getTime() < retryDelay) return null;
    await tx.admin_sessions.update({ where: { id: session.id }, data: { enrollment_id: null, enrollment_started_at: now } });
    return { previous: session.enrollment_id, staffId: staff.id };
  });
  if (!admitted) return null;
  let factorId: string | null = null;
  try {
    // Clean abandoned portal enrollments only. A verified factor is never removed here.
    const abandoned = proof.identity.factors.filter(({ id, name, status }) =>
      status === "unverified" && (id === admitted.previous || name.startsWith(factorLabel + " ")));
    for (const factor of abandoned) await proof.client.auth.mfa.unenroll({ factorId: factor.id });
    const result = await proof.client.auth.mfa.enroll({
      factorType: "totp", friendlyName: factorLabel + " " + now.toISOString(), issuer: "IRL Now Staff",
    });
    if (result.error || !result.data) throw new Error("Enrollment unavailable");
    factorId = result.data.id;
    const qr = await renderAuthenticatorQr(result.data.totp.qr_code);
    const recorded = await prisma.$transaction(async (tx) => {
      await lockStaff(tx);
      const checkedAt = new Date();
      const current = mode === "backup" ? await recheckPrivileged(tx, proof, "security.self", true, checkedAt)
        : await recheckAdmission(tx, proof, checkedAt);
      if (!current || current.session.enrollment_started_at?.getTime() !== now.getTime() ||
        (mode === "initial" && current.staff.mfa_setup_at && !current.staff.recovery_pending)) return false;
      await tx.admin_sessions.update({ where: { id: current.session.id }, data: { enrollment_id: factorId } });
      await recordAdminAudit(tx, { actor: admitted.staffId, action: "TOTP_ENROLLMENT", result: "SUCCESS" });
      return true;
    });
    if (recorded) return { qr, factorId };
    throw new Error("Enrollment changed");
  } catch {
    if (factorId) await proof.client.auth.mfa.unenroll({ factorId }).catch(() => undefined);
    await recordAdminAudit(prisma, { actor: admitted.staffId, action: "TOTP_ENROLLMENT", result: "FAILED" }).catch(() => undefined);
    return null;
  }
}

export async function verifyAdminTotp(proof: StaffAuthentication, factorId: string, code: string,
  mode: "login" | EnrollmentMode, now = new Date()) {
  const admitted = await prisma.$transaction(async (tx) => {
    await lockStaff(tx);
    const current = mode === "backup" ? await recheckPrivileged(tx, proof, "security.self", true, now)
      : await recheckAdmission(tx, proof, now);
    if (!current || current.session.mfa_failures >= adminLimits.attempts) return null;
    const { staff, session } = current;
    const newFactor = session.enrollment_id === factorId && session.enrollment_started_at &&
      now.getTime() - session.enrollment_started_at.getTime() < adminLimits.pending * 1000;
    const first = !staff.mfa_setup_at || staff.recovery_pending;
    const selected = proof.identity.factors.find(({ id }) => id === factorId);
    if (!selected || (mode === "login" ? selected.status !== "verified" || (!first && !staff.factors.some(({ id }) => id === factorId))
      : !newFactor || (mode === "initial" && !first))) return null;
    await tx.admin_sessions.update({ where: { id: session.id }, data: { mfa_failures: { increment: 1 } } });
    return { staffId: staff.id };
  });
  if (!admitted) return false;

  const after = await proof.client.auth.mfa.challengeAndVerify({ factorId, code })
    .then((response) => response.error ? null : readStaffIdentity(proof.client)).catch(() => null);
  const complete = after?.aal === "aal2" && after.userId === proof.identity.userId &&
    after.providerSession === proof.identity.providerSession &&
    after.factors.some(({ id, status }) => id === factorId && status === "verified");
  if (!complete || !after) {
    await prisma.$transaction(async (tx) => {
      await lockStaff(tx);
      await tx.admin_sessions.updateMany({ where: { id: proof.session.id, revoked_at: null,
        mfa_failures: { gte: adminLimits.attempts } }, data: { revoked_at: new Date() } });
      await recordAdminAudit(tx, { actor: admitted.staffId, action: "TOTP_VERIFY", result: "FAILED" });
    });
    return false;
  }

  return prisma.$transaction(async (tx) => {
    await lockStaff(tx);
    const verifiedAt = new Date();
    const current = mode === "backup" ? await recheckPrivileged(tx, proof, "security.self", true, verifiedAt)
      : await recheckAdmission(tx, proof, verifiedAt);
    if (!current || !await providerSessionIsActive(tx, after.userId, after.providerSession, verifiedAt)) return false;
    const { staff, session } = current;
    const first = !staff.mfa_setup_at || staff.recovery_pending;
    const known = staff.factors.some(({ id }) => id === factorId);
    const stillEnrolling = session.enrollment_id === factorId && session.enrollment_started_at &&
      verifiedAt.getTime() - session.enrollment_started_at.getTime() < adminLimits.pending * 1000;
    if (mode !== "login" && !stillEnrolling) return false;
    if (mode === "initial" && !first) return false;
    if (!known) {
      if ((!first && mode !== "backup") || staff.factors.length >= adminLimits.factorLimit ||
        await tx.admin_totp_factors.count({ where: { id: factorId } })) return false;
    }
    if (staff.status === "PENDING") {
      const invite = invitationFor(staff);
      if (!invite || (await tx.admin_invitations.updateMany({ where: { id: invite.id, accepted_at: null, revoked_at: null,
        expires_at: { gt: verifiedAt } }, data: { accepted_at: verifiedAt } })).count !== 1) return false;
      await recordAdminAudit(tx, { actor: staff.id, target: staff.id, action: "ACCEPT_INVITE", result: "SUCCESS" });
    }
    if (!known) await tx.admin_totp_factors.create({ data: { id: factorId, staff_id: staff.id } });
    if (first || staff.status === "PENDING") {
      await tx.admin_staff.update({ where: { id: staff.id }, data: {
        status: "ACTIVE", mfa_setup_at: verifiedAt, recovery_pending: false, recovery_until: null,
      } });
    }
    await tx.admin_sessions.update({ where: { id: session.id }, data: {
      factor_id: factorId, mfa_at: verifiedAt, last_seen_at: verifiedAt, mfa_failures: 0,
      enrollment_id: null, enrollment_started_at: null,
    } });
    await recordAdminAudit(tx, { actor: staff.id, action: "TOTP_VERIFY", result: "SUCCESS" });
    return true;
  });
}

export async function removeTrustedTotp(proof: StaffAuthentication, factorId: string) {
  const removed = await prisma.$transaction(async (tx) => {
    await lockStaff(tx);
    const now = new Date();
    const current = await recheckPrivileged(tx, proof, "security.self", true, now);
    if (!current || current.session.factor_id === factorId || !current.staff.factors.some(({ id }) => id === factorId)) return false;
    await tx.admin_totp_factors.update({ where: { id: factorId }, data: { revoked_at: now } });
    await tx.admin_sessions.updateMany({ where: { staff_id: current.staff.id, factor_id: factorId, revoked_at: null }, data: { revoked_at: now } });
    await recordAdminAudit(tx, { actor: current.staff.id, target: current.staff.id, action: "TOTP_REMOVAL", result: "SUCCESS" });
    return true;
  });
  if (!removed) return "denied";
  const result = await proof.client.auth.mfa.unenroll({ factorId }).catch(() => null);
  if (!result || result.error) {
    await recordAdminAudit(prisma, { actor: proof.staff.id, action: "TOTP_REMOVAL", result: "FAILED", reason: "PROVIDER_UNAVAILABLE" }).catch(() => undefined);
    return "portal-only";
  }
  return "removed";
}
