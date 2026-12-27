import Link from "next/link";
import type { ReactNode } from "react";
import { logoutAction } from "@/actions/feed";
import brand from "@/components/landing/landing.module.css";
import { PlanShell } from "@/components/plans/plan-shell";
import buttons from "@/components/plans/plans.module.css";
import styles from "@/components/profile/profile-sprint.module.css";
import { ThemeSelect } from "@/components/theme-preference";
import type { getCurrentUserOrRedirect } from "@/server/auth";

export function BusinessManagementShell({ viewer, children }: {
  viewer: Awaited<ReturnType<typeof getCurrentUserOrRedirect>>; children: ReactNode;
}) {
  if (viewer.profile?.full_name) return <PlanShell viewer={viewer}>{children}</PlanShell>;
  return <div className={`${brand.surface} ${styles.publicShell}`}>
    <header className={styles.page}>
      <div className={styles.identity}>
        <Link href="/business/manage" className={brand.brand} aria-label="IRL Now Business Management">
          <span className={brand.wordmark} aria-hidden />
        </Link>
        <nav aria-label="Business account" className={styles.actions}>
          <Link href="/settings" className={buttons.textButton}>Settings</Link>
          <ThemeSelect />
          <form action={logoutAction}><button type="submit" className={buttons.textButton}>Log out</button></form>
        </nav>
      </div>
    </header>
    <main className={styles.page}>{children}</main>
  </div>;
}
