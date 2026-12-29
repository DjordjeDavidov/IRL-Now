import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthenticatorEnrollment } from "@/components/admin/admin-forms";
import { AdminAuthShell, AdminHeading, StaffSignOut } from "@/components/admin/admin-shell";
import buttons from "@/components/plans/plans.module.css";
import styles from "@/components/admin/admin.module.css";
import { adminAuthConfig, adminLimits } from "@/lib/auth/admin-config";
import { authorized, staffAuthentication } from "@/server/admin/access";

export const metadata = { title: "Set up an authenticator" };

export default async function MfaSetupPage({ searchParams }: { searchParams: Promise<{ backup?: string }> }) {
  if (!adminAuthConfig()) notFound();
  const [proof, { backup }] = await Promise.all([staffAuthentication(), searchParams]);
  if (!proof) redirect("/admin/login");
  const mode = backup === "1" ? "backup" : "initial";
  if (mode === "backup" && !authorized(proof, "security.self", true)) redirect("/admin/mfa/verify?returnTo=security");
  if (mode === "initial" && (!proof.initialSetup || proof.identity.factors.some(({ status }) => status === "verified"))) redirect("/admin/mfa/verify");
  const atLimit = mode === "backup" && proof.staff.factors.length >= adminLimits.factorLimit;
  return <AdminAuthShell>
    <AdminHeading title={mode === "backup" ? "Add a backup authenticator" : "Set up an authenticator"}
      subtitle={mode === "backup" ? "Use a different authenticator or device so you can sign in if you lose access to the first." :
        "An authenticator is required to open the staff portal."} />
    <section className={styles.panel} aria-label="Authenticator enrollment">
      {atLimit ? <p className={styles.note}>You have reached the limit for trusted authenticators.</p> : <AuthenticatorEnrollment mode={mode} />}
    </section>
    <div className={styles.actions}>
      {mode === "backup" && <Link href="/admin/security" className={buttons.secondary}>Back to security</Link>}
      <StaffSignOut />
    </div>
  </AdminAuthShell>;
}
