import Link from "next/link";
import { requestRecoveryAction } from "@/actions/supabase-auth";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthShell, authMetadata } from "@/components/auth/auth-shell";
import styles from "@/components/auth/auth.module.css";

export const metadata = authMetadata("Forgot password");

export default function ForgotPassword() {
  return <AuthShell title="Forgot password?" subtitle="We’ll send you a link to reset it.">
    <AuthForm mode="forgot" submit={requestRecoveryAction} />
    <p className={styles.footer}><Link href="/login">Back to log in</Link></p>
  </AuthShell>;
}
