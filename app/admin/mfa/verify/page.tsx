import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthenticatorCode } from "@/components/admin/admin-forms";
import { AdminAuthShell, AdminHeading, StaffSignOut } from "@/components/admin/admin-shell";
import buttons from "@/components/plans/plans.module.css";
import styles from "@/components/admin/admin.module.css";
import { adminAuthConfig } from "@/lib/auth/admin-config";
import { staffAuthentication } from "@/server/admin/access";

export const metadata = { title: "Verify staff sign-in" };

export default async function MfaVerifyPage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  if (!adminAuthConfig()) notFound();
  const [proof, params] = await Promise.all([staffAuthentication(), searchParams]);
  if (!proof) redirect("/admin/login");
  const returnTo = params.returnTo === "staff" || params.returnTo === "security" ? params.returnTo : "home";
  const choices = proof.choices.map(({ id, name }) => ({ id, name }));
  const needsSetup = !choices.length && proof.initialSetup && !proof.identity.factors.some(({ status }) => status === "verified");
  return <AdminAuthShell>
    <AdminHeading title="Verify with your authenticator" subtitle="Enter the current code from a trusted authenticator." />
    <section className={styles.panel} aria-label="Staff verification">
      {choices.length > 0 ? <AuthenticatorCode mode="login" choices={choices} returnTo={returnTo} /> :
        needsSetup ? <Link href="/admin/mfa/setup" prefetch={false} className={buttons.primary}>Set up an authenticator</Link> :
          <p className={styles.note}>A trusted authenticator is unavailable. Contact your verified project operator for account recovery.</p>}
    </section>
    <StaffSignOut />
  </AdminAuthShell>;
}
