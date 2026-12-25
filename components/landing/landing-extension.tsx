import Image from "next/image";
import Link from "next/link";
import { CalendarDays, Camera, Clapperboard, Languages, MapPin, Mountain, Users } from "lucide-react";
import { legalUrl } from "@/lib/auth/config";
import { ThemeSelect } from "@/components/theme-preference";
import { categoryImage } from "./categories";
import { LandingMapPreview } from "./landing-map-preview";
import { LandingSearchPreview } from "./landing-search-preview";
import { alexPreview } from "./preview-data";
import styles from "./landing-extension.module.css";
import landing from "./landing.module.css";

function PeoplePlans() {
  const interestIcons = [Clapperboard, Camera, Mountain];

  return (
    <div className={`${styles.tileGrid} ${styles.peopleGrid}`}>
      <article className={`${styles.peopleCard} ${styles.personCard}`}>
        <span className={styles.exampleTag}>Example</span>
        <div className={styles.personTop}>
          <div className={styles.personAvatar}><Image src={alexPreview.image} alt="" fill sizes="(min-width: 72rem) 150px, (min-width: 38rem) 110px, 60px" /></div>
          <div className={styles.personIdentity}>
            <h3>{alexPreview.title}</h3>
            <p className={styles.meta}><MapPin aria-hidden="true" />{alexPreview.location}</p>
          </div>
          <span className={styles.match}>{alexPreview.match}% interest match</span>
        </div>
        <div className={styles.personInterests}>
          <p>Shared interests</p>
          <ul className={styles.interests}>
            {alexPreview.interests.map((interest, index) => {
              const Icon = interestIcons[index];
              return <li key={interest}><Icon aria-hidden="true" />{interest}</li>;
            })}
          </ul>
        </div>
        <p className={styles.personBio}>{alexPreview.bio}</p>
      </article>
      <article className={`${styles.peopleCard} ${styles.communityCard}`}>
        <span className={styles.exampleTag}>Example</span>
        <div className={styles.peoplePhoto}><Image src={categoryImage("language")} alt="" fill sizes="(min-width: 72rem) 400px, (min-width: 38rem) 40vw, 110px" /></div>
        <div className={styles.peopleCopy}>
          <div className={styles.communityHeading}>
            <span className={styles.communityIcon}><Languages aria-hidden="true" /></span>
            <div><h3>Belgrade Language Exchange</h3><p className={styles.meta}><Users aria-hidden="true" />Language exchange</p></div>
          </div>
          <p className={styles.communityDescription}>A Sunday coffee meetup to practice languages, share local tips and meet people new to the city.</p>
        </div>
      </article>
      <article className={`${styles.peopleCard} ${styles.activityCard}`}>
        <span className={styles.exampleTag}>Example</span>
        <div className={styles.peoplePhoto}><Image src={categoryImage("music")} alt="" fill sizes="(min-width: 72rem) 400px, (min-width: 38rem) 40vw, 110px" /></div>
        <div className={styles.peopleCopy}>
          <h3>Small stage, big night</h3>
          <p className={styles.meta}><CalendarDays aria-hidden="true" />Sat 26 Dec · 21:00</p>
          <p className={styles.meta}><MapPin aria-hidden="true" />Savamala · Music venue</p>
        </div>
      </article>
    </div>
  );
}

export function LandingExtension() {
  return (
    <div className={`${landing.frame} ${styles.extension}`}>
      <section aria-labelledby="landing-ai-search" className={`${styles.section} ${styles.searchSection}`}>
        <div className={styles.intro}>
          <h2 id="landing-ai-search">Just say what you&apos;re up for.<svg className={styles.headingBurst} viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M5 19 10 5m1 24 17-16m-8 23 15-2" stroke="currentColor" strokeLinecap="round" strokeWidth="4" /></svg></h2>
          <p>AI search helps you find relevant people, plans and communities.</p>
        </div>
        <LandingSearchPreview />
      </section>
      <section aria-labelledby="landing-map" className={styles.section}>
        <div className={styles.intro}>
          <h2 id="landing-map">Your city, in motion.</h2>
          <p>Discover public plans, places and moments around you.</p>
        </div>
        <LandingMapPreview />
      </section>
      <section aria-labelledby="landing-people" className={styles.section}>
        <div className={styles.intro}>
          <h2 id="landing-people">Good plans start with your people.</h2>
          <p>Meet people with shared interests, find communities and make a plan together.</p>
        </div>
        <PeoplePlans />
      </section>
      <section aria-labelledby="landing-final-cta" className={styles.cta}>
        <h2 id="landing-final-cta">Make something happen.</h2>
        <Link className={`${landing.button} ${styles.ctaButton}`} href="/register">Get started</Link>
      </section>
    </div>
  );
}

export function LandingFooter() {
  const terms = legalUrl(process.env.IRL_TERMS_URL);
  const privacy = legalUrl(process.env.IRL_PRIVACY_URL);
  return (
    <footer className={landing.frame}>
      <div className={styles.footer}>
        <Link href="/" className={landing.brand} aria-label="IRL Now home"><span className={landing.wordmark} aria-hidden="true" /></Link>
        <nav aria-label="Footer">
          {terms ? <Link href={terms}>Terms</Link> : <span>Terms<span className={styles.visuallyHidden}> pending publication</span></span>}
          {privacy ? <Link href={privacy}>Privacy</Link> : <span>Privacy<span className={styles.visuallyHidden}> policy pending publication</span></span>}
          <Link href="/demo">Explore demo</Link>
        </nav>
        <ThemeSelect />
      </div>
    </footer>
  );
}
