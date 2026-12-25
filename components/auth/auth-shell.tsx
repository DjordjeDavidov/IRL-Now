import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ChevronRight, MapPin } from "lucide-react";
import type { ReactNode } from "react";
import { brandIcons } from "@/components/landing/brand";
import { ThemeSelect } from "@/components/theme-preference";
import landing from "@/components/landing/landing.module.css";
import styles from "./auth.module.css";

export function authMetadata(title: string) {
  return { title: `${title} | IRL Now`, icons: brandIcons, robots: { index: false, follow: false } };
}

function Wordmark({ mobile = false }: { mobile?: boolean }) {
  return <Link href="/" aria-label="IRL Now home" className={`${landing.brand} ${mobile ? styles.mobileBrand : styles.artBrand}`}>
    <span className={landing.wordmark} aria-hidden="true" />
  </Link>;
}

function AuthArtwork() {
  return (
    <div className={styles.art}>
      <Wordmark />
      <div className={styles.artContents} aria-hidden="true">
        <svg className={styles.tabletTrail} viewBox="0 0 370 130" fill="none" preserveAspectRatio="xMidYMid meet">
          <path d="M7 107C82 63 137 128 192 89c29-21 45-46 84-36 31 8 53 15 76-12" stroke="white" strokeWidth="9" strokeLinecap="round" />
          <path d="M7 107C82 63 137 128 192 89c29-21 45-46 84-36 31 8 53 15 76-12" stroke="#5143da" strokeWidth="5" strokeLinecap="round" />
          <circle cx="9" cy="106" r="8" fill="#5143da" stroke="white" strokeWidth="4" />
          <path d="M352 49c-7-11-16-20-16-29a16 16 0 0 1 32 0c0 9-9 18-16 29Z" fill="#5143da" stroke="white" strokeWidth="4" />
          <circle cx="352" cy="20" r="5" fill="white" />
        </svg>
        <svg className={styles.trail} viewBox="0 0 420 340" fill="none" preserveAspectRatio="xMidYMid meet">
          <path d="M40 94C40 135 78 154 119 144c32-7 50 24 72 52 22 29 65 14 98 51l24 27" stroke="white" strokeWidth="9" strokeLinecap="round" />
          <path d="M40 94C40 135 78 154 119 144c32-7 50 24 72 52 22 29 65 14 98 51l24 27" stroke="#5143da" strokeWidth="5" strokeLinecap="round" />
          <circle cx="313" cy="274" r="8" fill="#5143da" stroke="white" strokeWidth="4" />
        </svg>
        <MapPin className={styles.artPin} fill="#5143da" color="white" aria-hidden="true" />
        <div className={`${styles.preview} ${styles.night}`}>
          <div className={styles.previewImage}><Image src="/landing/music.webp" alt="" fill sizes="(min-width: 64rem) 230px, 1px" /></div>
          <strong>Night at District</strong>
          <p><MapPin /> Belgrade · Fri, 22:00 <ChevronRight /></p>
        </div>
        <div className={`${styles.preview} ${styles.match}`}>
          <div className={styles.previewImage}>
            <Image src="/landing/hiking.webp" alt="" fill sizes="(min-width: 68rem) 220px, 1px" />
          </div>
          <strong>92% activity match</strong>
          <p>Hiking · Photography <ChevronRight /></p>
        </div>
        <div className={`${styles.preview} ${styles.tennis}`}>
          <div className={styles.previewImage}><Image src="/landing/tennis.webp" alt="" fill sizes="(min-width: 64rem) 260px, 1px" /></div>
          <strong>Park tennis</strong>
          <p><MapPin /> Tašmajdan · Sat, 16:30 <ChevronRight /></p>
        </div>
      </div>
      <span className={styles.illustrationNote}>Illustrative preview</span>
    </div>
  );
}

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className={`${landing.surface} ${styles.shell}`}>
      <AuthArtwork />
      <main className={styles.panel}>
        <div className={styles.content}>
          <div className={styles.topBar}>
            <Link href="/" className={styles.back}><ArrowLeft size={20} aria-hidden="true" /> Back</Link>
            <ThemeSelect />
          </div>
          <Wordmark mobile />
          <h1>{title}</h1>
          <p className={styles.subtitle}>{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
