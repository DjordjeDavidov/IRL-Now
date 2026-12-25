import Link from "next/link";
import { cookies } from "next/headers";
import { resetPasswordAction } from "@/actions/supabase-auth";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthShell, authMetadata } from "@/components/auth/auth-shell";
import { RECOVERY_COOKIE } from "@/lib/auth/config";
import styles from "@/components/auth/auth.module.css";

export const metadata = authMetadata("Reset password");

export default async function ResetPassword({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const valid = (await cookies()).has(RECOVERY_COOKIE) && !notice;
  return <AuthShell title="Reset password." subtitle="Choose a new password for your account.">
    {valid ? <AuthForm mode="reset" submit={resetPasswordAction} /> : <>
      <p className={styles.notice} role="status">{notice === "failed" ? "The password could not be updated. Request a new link and try again." : "This reset link is invalid or expired."}</p>
      <Link className={styles.primary} href="/forgot-password">Request a new link</Link>
    </>}
    <p className={styles.footer}><Link href="/login">Back to log in</Link></p>
  </AuthShell>;
}
