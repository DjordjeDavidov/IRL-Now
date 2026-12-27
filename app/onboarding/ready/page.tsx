import Link from "next/link";
import { redirect } from "next/navigation";
import { authMetadata } from "@/components/auth/auth-shell";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import styles from "@/components/onboarding/onboarding.module.css";
import { getCurrentUserOrRedirect } from "@/server/auth";

export const metadata = authMetadata("Profile ready");

export default async function ProfileReadyPage() {
  const viewer = await getCurrentUserOrRedirect();
  if (!viewer.profile?.full_name) redirect("/onboarding");
  const firstName = viewer.profile.full_name.trim().split(/\s+/)[0];
  return <OnboardingShell title={`You’re in, ${firstName}.`} subtitle="Your personal profile is ready.">
    <div className={styles.footer}><Link className={styles.primary} href="/home">Go to Home</Link></div>
  </OnboardingShell>;
}
