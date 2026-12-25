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
    <p className={styles.statusText}>Enter your existing IRL Now password to keep your profile, plans and messages. If you no longer have it, contact the IRL Now team for account recovery.</p>
    <AuthForm mode="link" submit={claimLegacyAction} />
    <form action={cancelLinkAction}><button type="submit" className={styles.cancel}>Cancel and log out</button></form>
  </AuthShell>;
}
