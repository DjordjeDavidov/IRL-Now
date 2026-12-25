import Image from "next/image";
import { Camera, CircleDot, Clapperboard, MapPin, Mountain, Music2, Plus, SlidersHorizontal, Utensils } from "lucide-react";
import { categoryImage } from "./categories";
import styles from "./landing.module.css";

const pins = [
  { name: "photoPin", Icon: Camera },
  { name: "tennisPin", Icon: CircleDot },
  { name: "trailPin", Icon: Mountain },
  { name: "musicPin", Icon: Music2 },
  { name: "foodPin", Icon: Utensils },
] as const;

export function ProductShowcase() {
  return (
    <figure className={styles.showcase}>
      <div className={styles.stage} aria-hidden="true">
        <div className={styles.blob} />
        <div className={styles.spark}><i /><i /><i /></div>

        <div className={`${styles.previewCard} ${styles.phone}`}>
          <div className={styles.phoneTop}>
            <p className={styles.phoneTitle}>Discover</p>
            <span className={styles.phoneLocation}><MapPin /> Belgrade <SlidersHorizontal /></span>
          </div>
          <div className={styles.map}>
            {pins.map(({ name, Icon }) => <span key={name} className={`${styles.pin} ${styles[name]}`}><Icon /></span>)}
          </div>
        </div>

        <div className={`${styles.previewCard} ${styles.match}`}>
          <div className={styles.friendsPhoto}>
            <Image src={categoryImage("hiking")} fill alt="" sizes="(min-width: 68rem) 150px, 25vw" />
          </div>
          <span className={styles.matchScore}>92% activity match</span>
          <p className={styles.sharedLabel}>Shared interests</p>
          <span className={styles.interest}><Mountain /> Hiking</span>
          <span className={styles.interest}><Camera /> Photography</span>
        </div>

        <div className={`${styles.previewCard} ${styles.featuredPlan}`}>
          <div className={styles.featuredPhoto}>
            <Image src={categoryImage("music")} fill alt="" sizes="(max-width: 600px) 35vw, (max-width: 1120px) 26vw, 250px" preload />
            <span><Music2 /></span>
          </div>
          <div className={styles.featuredCopy}>
            <p>Live music · 21:00</p>
            <div><span><MapPin /> Savamala</span><span className={styles.mockJoin}>Join</span></div>
          </div>
        </div>

        <div className={`${styles.previewCard} ${styles.miniCard} ${styles.screening}`}>
          <div className={styles.miniPhoto}><Image src={categoryImage("movies")} fill alt="" sizes="100px" /></div>
          <div className={styles.miniCopy}>
            <p>Late horror screening</p>
            <span>Saturday · 20:30</span>
            <span>Dorćol</span>
          </div>
          <span className={styles.miniIcon}><Clapperboard /></span>
        </div>

        <div className={`${styles.previewCard} ${styles.miniCard} ${styles.tennis}`}>
          <div className={styles.miniPhoto}><Image src={categoryImage("tennis")} fill alt="" sizes="100px" /></div>
          <div className={styles.miniCopy}>
            <p>Park tennis</p>
            <span>Saturday · 16:30</span>
            <span>Tašmajdan Courts</span>
          </div>
          <span className={styles.miniIcon}><Plus /></span>
        </div>
      </div>
      <figcaption className={styles.previewLabel}>Product preview <span aria-hidden="true">·</span> Fictional activities
        <span className={styles.assistiveCopy}>A group of hikers with a 92% activity match based on their shared interests in hiking and photography.</span>
      </figcaption>
    </figure>
  );
}
