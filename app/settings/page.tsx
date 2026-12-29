import { toNavbarUser, toSettingsUser } from "@/lib/user-projections";
import Link from "next/link";
import { BusinessManagementShell } from "@/components/business/business-management-shell";
import { PlanHeading } from "@/components/plans/plan-shell";
import styles from "@/components/profile/profile-sprint.module.css";
import { hasCompletedBusinessOnboarding } from "@/server/onboarding";
import { redirect } from "next/navigation";
import { logoutAction } from "@/actions/feed";
import { isSupabaseAuthEnabled } from "@/lib/auth/config";
import { changePasswordAction } from "@/actions/auth";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { getOnboardingData } from "@/server/queries";
import { Navbar } from "@/components/navbar";
import { MobileNav } from "@/components/mobile-nav";
import { ThemeSelect } from "@/components/theme-preference";
import { SettingsForm } from "../../components/settings/settings-form";
import { PasswordChangeForm } from "../../components/settings/password-change-form";
import { updateSettingsAction } from "@/actions/profile";

export default async function SettingsPage() {
  const currentUser = await getCurrentUserOrRedirect();
  if (!currentUser.profile?.full_name) {
    if (!await hasCompletedBusinessOnboarding(currentUser.id)) redirect("/onboarding");
    return <BusinessManagementShell viewer={currentUser}>
      <div className={styles.page}>
        <PlanHeading title="Account settings" back="/business/manage" />
        <section className={styles.panel}>
          <h2>Sign-in email</h2>
          <p className={styles.meta}>{currentUser.email}</p>
        </section>
        <PasswordChangeForm action={changePasswordAction} />
        <Link className={styles.textLink} href="/membership">Membership</Link>
        <Link href="/onboarding?personal=1" className={styles.textLink}>Create a personal profile</Link>
      </div>
    </BusinessManagementShell>;
  }
  const data = await getOnboardingData();

  return (
    <div className="app-shell">
      <div className="mx-auto min-h-screen w-full max-w-7xl px-4 pb-28 pt-4 sm:px-6 lg:px-8 lg:pb-12">
        <Navbar user={toNavbarUser(currentUser)} logoutAction={logoutAction} />

        <div className="mx-auto max-w-6xl py-8">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)] lg:items-start">
            <SettingsForm
              emailManaged={isSupabaseAuthEnabled()}
              action={updateSettingsAction}
              user={toSettingsUser(currentUser)}
              languages={data.languages}
              interests={data.interests}
              vibeTags={data.vibeTags}
              activityCategories={data.activityCategories}
            />
            <aside className="space-y-4 lg:sticky lg:top-6">
              <div className="surface-card p-4"><ThemeSelect /></div>
              <Link className="surface-card block p-4" href="/membership">Membership and personalization</Link>
              <PasswordChangeForm action={changePasswordAction} />
            </aside>
          </div>
        </div>

        <MobileNav />
      </div>
    </div>
  );
}
