import Link from "next/link";
import { AuthShell, authMetadata } from "@/components/auth/auth-shell";
import styles from "@/components/auth/auth.module.css";

export const metadata = authMetadata("Check your email");

export default async function CheckEmail({ searchParams }: { searchParams: Promise<{ flow?: string }> }) {
  const { flow } = await searchParams;
  const recovery = flow === "recovery";
  return <AuthShell title="Check your email." subtitle={recovery ? "Look for your password reset link." : "Look for your account confirmation link."}>
    <p className={styles.statusText} role="status">{recovery
      ? "If an eligible account uses that address, a reset link will arrive shortly. Check your spam folder as well."
      : "Follow the link to confirm your email. If you already have an account, log in or use the recovery option."}</p>
    <Link className={styles.primary} href={recovery ? "/forgot-password" : "/login"}>{recovery ? "Try another email" : "Continue to log in"}</Link>
    {recovery && <p className={styles.footer}><Link href="/login">Back to log in</Link></p>}
  </AuthShell>;
}
