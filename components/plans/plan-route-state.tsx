import Link from "next/link";
import brand from "@/components/landing/landing.module.css";
import styles from "./plans.module.css";

export function PlanLoading() {
  return <div className={brand.surface}>
    <main className={styles.routeState}>
      <div className={styles.skeleton} role="status">Loading plans…</div>
    </main>
  </div>;
}

export function PlanLoadError({ reset }: { reset: () => void }) {
  return <div className={brand.surface}>
    <main className={styles.routeState}>
      <section className={styles.empty}>
        <h1>Plans could not load</h1>
        <p>Try again or return to Home.</p>
        <div className={styles.splitActions}>
          <button type="button" className={styles.primary} onClick={reset}>Try again</button>
          <Link className={styles.secondary} href="/home">Home</Link>
        </div>
      </section>
    </main>
  </div>;
}
