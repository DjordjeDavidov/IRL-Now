import Link from "next/link";
import brand from "@/components/landing/landing.module.css";
import styles from "@/components/plans/plans.module.css";

export function ProfileRouteLoading({ label }: { label: string }) {
  return <div className={brand.surface}><main className={styles.routeState}>
    <div className={styles.skeleton} role="status">Loading {label}…</div>
  </main></div>;
}

export function ProfileRouteError({ reset, title }: { reset: () => void; title: string }) {
  return <div className={brand.surface}><main className={styles.routeState}>
    <section className={styles.empty}>
      <h1>{title}</h1>
      <div className={styles.splitActions}>
        <button type="button" className={styles.primary} onClick={reset}>Try again</button>
        <Link href="/" className={styles.secondary}>IRL Now</Link>
      </div>
    </section>
  </main></div>;
}
