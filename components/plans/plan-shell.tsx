import type { ReactNode } from "react";
import { logoutAction } from "@/actions/feed";
import { ApplicationNavigation } from "@/components/application-navigation/application-navigation";
import brand from "@/components/landing/landing.module.css";
import type { getCurrentUserOrRedirect } from "@/server/auth";
import styles from "./plans.module.css";

export { PlanHeading } from "./plan-shell-heading";

export function PlanShell({ viewer, children }: {
  viewer: Awaited<ReturnType<typeof getCurrentUserOrRedirect>>;
  children: ReactNode;
}) {
  return <div className={brand.surface}>
    <div className={styles.layout}>
      <ApplicationNavigation viewerId={viewer.id} logoutAction={logoutAction} />
      <main className={styles.main}>{children}</main>
    </div>
  </div>;
}
