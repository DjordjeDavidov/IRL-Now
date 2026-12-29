import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminAuthShell, AdminHeading } from "@/components/admin/admin-shell";
import { StaffLoginForm } from "@/components/admin/admin-forms";
import { ThemeSelect } from "@/components/theme-preference";
import styles from "@/components/admin/admin.module.css";
import { adminAuthConfig } from "@/lib/auth/admin-config";
import { authorized, staffAuthentication } from "@/server/admin/access";

export const metadata = { title: "Staff sign-in" };

export default async function AdminLoginPage() {
  if (!adminAuthConfig()) notFound();
  const proof = await staffAuthentication();
  if (proof && authorized(proof, "portal.read")) redirect("/admin");
  return <AdminAuthShell>
    <AdminHeading title="Staff sign-in" subtitle="Use your provisioned work account and authenticator." />
    <section className={styles.panel} aria-label="Staff credentials">
      <StaffLoginForm />
    </section>
    <div className={styles.actions}><Link href="/login">IRL Now sign-in</Link><ThemeSelect /></div>
  </AdminAuthShell>;
}
