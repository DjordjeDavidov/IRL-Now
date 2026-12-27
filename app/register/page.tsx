import Link from "next/link";
import { redirect } from "next/navigation";
import { signUpAction } from "@/actions/supabase-auth";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthShell, authMetadata } from "@/components/auth/auth-shell";
import { EntryNotice, LegalNotice, SocialActions } from "@/components/auth/auth-entry";
import styles from "@/components/auth/auth.module.css";
import { getCurrentUser } from "@/server/auth";
import { signedInDestination } from "@/server/onboarding";

export const metadata = authMetadata("Create your account");

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ notice?: string | string[] }> }) {
  const user = await getCurrentUser();
  if (user) redirect(await signedInDestination(user.id, user.profiles?.full_name));
  const { notice } = await searchParams;
  return (
    <AuthShell title="Create your account." subtitle="Start making real plans.">
      <EntryNotice notice={notice} />
      <AuthForm mode="register" submit={signUpAction} />
      <SocialActions returnTo="register" />
      <LegalNotice />
      <p className={styles.footer}>Already have an account? <Link href="/login">Log in</Link></p>
    </AuthShell>
  );
}
