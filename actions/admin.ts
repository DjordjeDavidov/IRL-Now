"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ADMIN_SESSION_COOKIE } from "@/lib/auth/admin-config";
import { prisma } from "@/lib/prisma";
import type { FormState } from "@/lib/validation";
import { adminSameOrigin, authorized, lockStaff, openStaffAdmission, readAdminAccess, recheckPrivileged, staffAuthentication, staffSessionDigest } from "@/server/admin/access";
import { recordAdminAudit } from "@/server/admin/audit";
import { removeTrustedTotp, verifyAdminTotp } from "@/server/admin/mfa";
import { managementReasons, roles } from "@/server/admin/policy";
import { adminProviderClient, clearStaffCookies, readStaffIdentity } from "@/server/admin/provider";
import { changeStaff } from "@/server/admin/staff";

const signIn = z.object({ email: z.email().max(254), password: z.string().min(1).max(1024) });
const rejected = { message: "Could not sign in to the staff portal." };
const unavailable = { message: "This staff action is unavailable." };

export async function adminPasswordAction(_: FormState, data: FormData): Promise<FormState> {
  if (!await adminSameOrigin()) return rejected;
  const parsed = signIn.safeParse({ email: String(data.get("email") ?? "").trim(), password: data.get("password") });
  if (!parsed.success) return rejected;
  const client = await adminProviderClient();
  if (!client) return rejected;
  let destination: "/admin/mfa/setup" | "/admin/mfa/verify";
  try {
    const prior = await staffAuthentication();
    if (prior && authorized(prior, "portal.read")) return { message: "Sign out of this staff session before signing in again." };
    const { error } = await client.auth.signInWithPassword({ email: parsed.data.email.toLowerCase(), password: parsed.data.password });
    if (error) {
      await recordAdminAudit(prisma, { action: "PASSWORD_SIGN_IN", result: "FAILED" }).catch(() => undefined);
      return rejected;
    }
    const identity = await readStaffIdentity(client);
    if (!identity || !await openStaffAdmission(identity)) {
      await clearStaffCookies(client);
      return rejected;
    }
    if (prior) {
      await prisma.admin_sessions.updateMany({ where: { id: prior.session.id, revoked_at: null }, data: { revoked_at: new Date() } });
    }
    destination = identity.factors.some(({ status }) => status === "verified") ? "/admin/mfa/verify" : "/admin/mfa/setup";
  } catch {
    await clearStaffCookies(client).catch(() => undefined);
    return rejected;
  }
  redirect(destination);
}

const totpInput = z.object({
  factorId: z.uuid(), code: z.string().regex(/^\d{6}$/), mode: z.enum(["login", "initial", "backup"]), returnTo: z.enum(["home", "staff", "security"]),
});

export async function adminTotpAction(_: FormState, form: FormData): Promise<FormState> {
  if (!await adminSameOrigin()) return unavailable;
  const input = totpInput.safeParse({
    factorId: form.get("factor"), code: form.get("code"), mode: form.get("mode"), returnTo: form.get("returnTo"),
  });
  if (!input.success) return { message: "Enter a six-digit code from your authenticator." };
  const proof = await staffAuthentication();
  if (!proof) return { message: "Your staff sign-in expired. Sign in again." };
  const { factorId, code, mode, returnTo } = input.data;
  try {
    if (!await verifyAdminTotp(proof, factorId, code, mode)) {
      return { message: "Could not verify the code. Check your authenticator, or sign in again if the session expired." };
    }
  } catch { return { message: "Could not verify the code. Try again." }; }
  const destinations = { home: "/admin", security: "/admin/security", staff: "/admin/staff" } as const;
  redirect(destinations[returnTo]);
}

export async function adminSignOut() {
  if (!await adminSameOrigin()) return;
  const id = staffSessionDigest((await cookies()).get(ADMIN_SESSION_COOKIE)?.value);
  if (id) {
    await prisma.$transaction(async (tx) => {
      const session = await tx.admin_sessions.findUnique({ where: { id }, select: { staff_id: true } });
      const changed = await tx.admin_sessions.updateMany({ where: { id, revoked_at: null }, data: { revoked_at: new Date() } });
      if (session && changed.count) await recordAdminAudit(tx, { actor: session.staff_id, action: "SIGN_OUT", result: "SUCCESS" });
    }).catch(() => undefined);
  }
  await clearStaffCookies(await adminProviderClient());
  redirect("/admin/login");
}

export async function staffManagementAction(_: FormState, form: FormData): Promise<FormState> {
  if (!await adminSameOrigin()) return unavailable;
  const proof = await readAdminAccess("staff.manage", true);
  if (!proof) return { message: "Verify your authenticator again before changing staff access." };
  const common = z.object({ role: z.enum(roles), reason: z.enum(managementReasons) });
  const operation = form.get("operation");
  const input = common.and(operation === "invite"
    ? z.object({ operation: z.literal("invite"), authUser: z.uuid() })
    : z.object({ operation: z.enum(["role", "suspend", "revoke", "restore", "cancel"]), staffId: z.uuid() }))
    .safeParse({ operation, authUser: form.get("authUser"), staffId: form.get("staffId"),
      role: form.get("role") ?? "SUPPORT", reason: form.get("reason") });
  if (!input.success) return { message: "Check the verified Supabase user ID, staff role and reason." };
  try {
    const result = await changeStaff(proof, input.data);
    const errors: Record<string, string> = {
      "fresh-required": "Verify your authenticator again before changing staff access.",
      SELF_CHANGE: "A different Owner must change your staff access.",
      LAST_OWNER: "At least one active Owner is required.",
      TARGET_UNAVAILABLE: "The verified identity or this change is unavailable.",
    };
    if (result !== "applied") return { message: errors[result] ?? "Staff access could not be updated." };
    revalidatePath("/admin/staff");
    revalidatePath("/admin/security");
    return { message: operation === "invite" ? "Invitation recorded for the verified Auth identity." : "Staff access updated.", success: true };
  } catch { return { message: "Could not update staff access. Try again." }; }
}

export async function manageAdminSecurityAction(_: FormState, form: FormData): Promise<FormState> {
  if (!await adminSameOrigin()) return unavailable;
  const proof = await readAdminAccess("security.self", true);
  if (!proof) return { message: "Verify your authenticator again before changing security settings." };
  try {
    if (form.get("operation") === "revoke-sessions") {
      const result = await prisma.$transaction(async (tx) => {
        await lockStaff(tx);
        const current = await recheckPrivileged(tx, proof, "security.self", true);
        if (!current) return null;
        const changed = await tx.admin_sessions.updateMany({ where: {
          staff_id: current.staff.id, id: { not: current.session.id }, revoked_at: null,
        }, data: { revoked_at: new Date() } });
        await recordAdminAudit(tx, { actor: current.staff.id, action: "REVOKE_SESSIONS", result: "SUCCESS" });
        return changed.count;
      });
      if (result === null) return unavailable;
      revalidatePath("/admin/security");
      return { message: result ? "Other staff sessions were revoked." : "There are no other staff sessions to revoke.", success: true };
    }
    const factor = z.uuid().safeParse(form.get("factor"));
    if (form.get("operation") !== "remove-factor" || !factor.success) return unavailable;
    const result = await removeTrustedTotp(proof, factor.data);
    if (result === "denied") return { message: "Verify with another trusted authenticator before removing this one." };
    revalidatePath("/admin/security");
    return { message: result === "portal-only" ? "Staff access was removed for this factor. Ask your project operator to remove it from Supabase."
      : "Authenticator removed.", success: true };
  } catch { return { message: "Could not update security settings. Try again." }; }
}
