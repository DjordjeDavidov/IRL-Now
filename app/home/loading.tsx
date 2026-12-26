import brand from "@/components/landing/landing.module.css";
import styles from "@/components/home/home.module.css";
import { HomePlaceholder } from "@/components/home/home-placeholder";

export default function LoadingHome() {
  return (
    <div className={brand.surface}>
      <main className={styles.routeLoading}>
        <HomePlaceholder label="Loading Home" large />
      </main>
    </div>
  );
}
