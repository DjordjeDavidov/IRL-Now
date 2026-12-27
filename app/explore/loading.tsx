import brand from "@/components/landing/landing.module.css";
import styles from "@/components/explore/discover.module.css";

export default function ExploreLoading() {
  return <main className={brand.surface}><p className={styles.empty} role="status">Loading Discover…</p></main>;
}
