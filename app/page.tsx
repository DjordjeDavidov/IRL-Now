import type { Metadata, Viewport } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { brandIcons, LandingHeader } from "@/components/landing/brand";
import { landingCategories, categoryImage } from "@/components/landing/categories";
import { LandingExtension, LandingFooter } from "@/components/landing/landing-extension";
import { ProductShowcase } from "@/components/landing/product-showcase";
import styles from "@/components/landing/landing.module.css";
import { getCurrentUser } from "@/server/auth";

export const metadata: Metadata = {
  title: "IRL Now | No plans? Not anymore.",
  description: "Find your people. Make something happen.",
  icons: brandIcons,
};

export const viewport: Viewport = { viewportFit: "cover" };

export default async function LandingPage() {
  if (await getCurrentUser()) redirect("/home");

  return (
    <div className={styles.surface}>
      <main>
        <div className={styles.welcome}>
          <div className={styles.frame}>
            <LandingHeader />
            <section className={styles.hero} aria-labelledby="landing-heading">
              <div className={styles.heroCopy}>
                <h1 id="landing-heading">No plans?<br />Not anymore.</h1>
                <p>Find your people. Make something happen.</p>
                <div className={styles.desktopActions}>
                  <Link className={`${styles.button} ${styles.primary}`} href="/register">Get started</Link>
                  <Link className={`${styles.button} ${styles.secondary}`} href="/demo">Explore a demo</Link>
                </div>
              </div>
              <ProductShowcase />
              <div className={styles.mobileActions}>
                <Link className={`${styles.button} ${styles.primary}`} href="/register">Get started</Link>
                <Link className={`${styles.button} ${styles.secondary}`} href="/login">Log in</Link>
                <Link className={`${styles.button} ${styles.textButton}`} href="/demo">Explore a demo</Link>
              </div>
            </section>
          </div>
        </div>
        <nav className={`${styles.frame} ${styles.categorySection}`} aria-label="Explore activity categories">
          <ul className={styles.categoryStrip}>
            {landingCategories.map(({ id, label, icon: Icon }) => (
              <li key={id}>
                <Link href={`/demo?category=${id}`} className={styles.categoryTile}>
                  <Image src={categoryImage(id)} alt="" fill sizes="(min-width: 1440px) 212px, (min-width: 601px) 16vw, 220px" />
                  <span><Icon aria-hidden="true" />{label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <LandingExtension />
      </main>
      <LandingFooter />
    </div>
  );
}
