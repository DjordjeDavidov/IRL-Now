import Link from "next/link";
import styles from "./landing.module.css";

export const brandIcons = {
  icon: [
    { url: "/brand/favicon.ico", sizes: "any" },
    { url: "/brand/favicon.svg", type: "image/svg+xml" },
  ],
  apple: "/brand/app-icon.png",
};

export function LandingHeader({ demo = false }: { demo?: boolean }) {
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.brand} aria-label="IRL Now home">
        <span className={styles.wordmark} aria-hidden="true" />
      </Link>
      <nav className={`${styles.headerActions} ${demo ? styles.demoHeaderActions : ""}`} aria-label="Account">
        <Link className={`${styles.button} ${styles.secondary}`} href="/login">Log in</Link>
        <Link className={`${styles.button} ${styles.primary}`} href="/register">Get started</Link>
      </nav>
    </header>
  );
}
