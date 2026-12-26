import Link from "next/link";
import { redirect } from "next/navigation";
import { cancelLinkAction, claimLegacyAction } from "@/actions/supabase-auth";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthShell, authMetadata } from "@/components/auth/auth-shell";
import styles from "@/components/auth/auth.module.css";
import { verifiedSupabaseUser } from "@/lib/auth/supabase-server";

export const metadata = authMetadata("Keep your existing account");

export default async function LegacyLinkPage() {
  if (!await verifiedSupabaseUser()) redirect("/login");
  return <AuthShell title="Keep your account." subtitle="Link your existing IRL Now account to your new sign-in.">
    <p className={styles.statusText}>Enter your existing IRL Now password to keep your profile, plans and messages.</p>
    <AuthForm mode="link" submit={claimLegacyAction} />
    <details className={styles.statusText}>
      <summary className="cursor-pointer font-semibold">Forgot your old IRL Now password?</summary>
      <p className="mt-2">Contact the IRL Now team for help verifying and recovering your existing account. A reset for your new sign-in password cannot unlock your old profile.</p>
      <p className={styles.footer}><Link href="/forgot-password">Reset your new sign-in password</Link></p>
    </details>
    <form action={cancelLinkAction}><button type="submit" className={styles.cancel}>Cancel and log out</button></form>
  </AuthShell>;
}
