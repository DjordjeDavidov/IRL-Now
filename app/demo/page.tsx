import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, CalendarDays, MapPin } from "lucide-react";
import { brandIcons, LandingHeader } from "@/components/landing/brand";
import { categories, categoryImage } from "@/components/landing/categories";
import styles from "@/components/landing/landing.module.css";

export const metadata: Metadata = {
  title: "Explore a demo | IRL Now",
  description: "Browse fictional IRL Now activities in a read-only demo.",
  icons: brandIcons,
};

type Props = { searchParams: Promise<{ category?: string | string[] }> };

export default async function DemoPage({ searchParams }: Props) {
  const { category } = await searchParams;
  const selected = categories.find(({ id }) => id === category);
  const plans = selected ? [selected] : categories;

  return (
    <div className={styles.surface}>
      <div className={styles.frame}>
        <LandingHeader demo />
        <main className={styles.demo}>
          <Link className={styles.back} href="/"><ArrowLeft aria-hidden="true" /> Back to IRL Now</Link>
          <p className={styles.eyebrow}>Public demo</p>
          <h1>Find your next plan.</h1>
          <p className={styles.demoIntro}>Explore fictional activities. This preview is read-only.</p>
          <nav className={styles.filters} aria-label="Filter sample activities">
            <Link href="/demo" aria-current={!selected ? "page" : undefined}>All plans</Link>
            {categories.map(({ id, label }) => <Link key={id} href={`/demo?category=${id}`} aria-current={selected?.id === id ? "page" : undefined}>{label}</Link>)}
          </nav>
          <div className={styles.demoGrid}>
            {plans.map(({ id, label, icon: Icon, title, place, time, detail }) => (
              <article key={id} className={styles.demoCard}>
                <div className={styles.demoPhoto}><Image src={categoryImage(id)} alt="" fill sizes="(min-width: 1100px) 33vw, (min-width: 601px) 50vw, 100vw" /></div>
                <div className={styles.demoCardBody}>
                  <p className={styles.demoCategory}><Icon aria-hidden="true" />{label}</p>
                  <h2>{title}</h2>
                  <p>{detail}</p>
                  <p className={styles.demoMeta}><CalendarDays aria-hidden="true" />{time}</p>
                  <p className={styles.demoMeta}><MapPin aria-hidden="true" />{place}</p>
                </div>
              </article>
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}
