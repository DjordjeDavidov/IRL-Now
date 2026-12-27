import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { logoutAction } from "@/actions/feed";
import brand from "@/components/landing/landing.module.css";
import { ThemeSelect } from "@/components/theme-preference";
import styles from "./onboarding.module.css";

export function OnboardingShell({ title, subtitle, back, progress, children }: {
  title: string; subtitle?: string; back?: string; progress?: { step: number; total: number }; children?: ReactNode;
}) {
  return <div className={`${brand.surface} ${styles.canvas}`}>
    <header className={styles.header}>
      <Link className={brand.brand} href="/" aria-label="IRL Now home"><span className={brand.wordmark} aria-hidden /></Link>
      <div className={styles.preferences}>
        <ThemeSelect />
        <form action={logoutAction}><button type="submit" className={styles.signOut}>Log out</button></form>
      </div>
    </header>
    <main className={styles.main}>
      {(back || progress) && <div className={styles.progressRow}>
        {back && <Link href={back} className={styles.back} aria-label="Back"><ArrowLeft size={20} aria-hidden /></Link>}
        {progress && <>
          <progress value={progress.step} max={progress.total} aria-label="Onboarding progress" />
          <span>{progress.step} of {progress.total}</span>
        </>}
      </div>}
      <div className={styles.headline}>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </main>
  </div>;
}
