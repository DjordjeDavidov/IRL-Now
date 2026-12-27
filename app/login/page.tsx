import Link from "next/link";
import { redirect } from "next/navigation";
import { isSupabaseAuthEnabled } from "@/lib/auth/config";
import { loginAction } from "@/actions/auth";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthShell, authMetadata } from "@/components/auth/auth-shell";
import { EntryNotice, SocialActions } from "@/components/auth/auth-entry";
import styles from "@/components/auth/auth.module.css";
import { getCurrentUser } from "@/server/auth";
import { signedInDestination } from "@/server/onboarding";

export const metadata = authMetadata("Log in");

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ notice?: string | string[] }> }) {
  const user = await getCurrentUser();
  if (user) redirect(await signedInDestination(user.id, user.profiles?.full_name));
  const { notice } = await searchParams;
  return (
    <AuthShell title="Welcome back." subtitle="Ready to make more plans?">
      <EntryNotice notice={notice} />
      <AuthForm mode="login" submit={loginAction} />
      <SocialActions returnTo="login" />
      <p className={styles.footer}>Don&apos;t have an account? <Link href="/register">Create account</Link></p>
      {isSupabaseAuthEnabled() && <p className={styles.legacy}><Link href="/register?notice=legacy">Link an older IRL Now account</Link></p>}
    </AuthShell>
  );
}
