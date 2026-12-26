import Link from "next/link";
import { ArrowLeft, X } from "lucide-react";
import type { ReactNode } from "react";
import { logoutAction } from "@/actions/feed";
import { ApplicationNavigation } from "@/components/application-navigation/application-navigation";
import brand from "@/components/landing/landing.module.css";
import type { getCurrentUserOrRedirect } from "@/server/auth";
import styles from "./plans.module.css";

export function PlanShell({ viewer, children }: {
  viewer: Awaited<ReturnType<typeof getCurrentUserOrRedirect>>;
  children: ReactNode;
}) {
  return (
    <div className={brand.surface}>
      <div className={styles.layout}>
        <ApplicationNavigation viewerId={viewer.id} logoutAction={logoutAction} />
        <main className={styles.main}>{children}</main>
      </div>
    </div>
  );
}

export function PlanHeading({ title, back, close, children }: {
  title: string; back?: string; close?: string; children?: ReactNode;
}) {
  return (
    <header className={styles.heading}>
      {back && <Link className={styles.iconButton} href={back} aria-label="Back"><ArrowLeft aria-hidden="true" /></Link>}
      <h1>{title}</h1>
      {children}
      {close && <Link className={styles.iconButton} href={close} aria-label="Close"><X aria-hidden="true" /></Link>}
    </header>
  );
}
