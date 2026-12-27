import type { ReactNode } from "react";
import { logoutAction } from "@/actions/feed";
import { ApplicationNavigation } from "@/components/application-navigation/application-navigation";
import brand from "@/components/landing/landing.module.css";
import styles from "./chat.module.css";

export function ChatShell({ viewerId, children }: { viewerId: string; children: ReactNode }) {
  return <div className={brand.surface}><div className={styles.app}>
    <ApplicationNavigation viewerId={viewerId} logoutAction={logoutAction} />
    <main className={styles.shell}>{children}</main>
  </div></div>;
}
