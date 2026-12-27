"use client";

import Link from "next/link";
import brand from "@/components/landing/landing.module.css";
import styles from "@/components/explore/discover.module.css";

export default function ExploreError({ reset }: { reset: () => void }) {
  return <main className={brand.surface}>
    <div className={styles.empty}>
      <p role="alert">Discover couldn’t load. Try again in a moment.</p>
      <button type="button" className={styles.chip} onClick={reset}>Try again</button>
      <Link className={styles.textLink} href="/home">Back to Home</Link>
    </div>
  </main>;
}
