import Image from "next/image";
import { ChevronRight, Flag, Gamepad2, MapPin, Music2, Plus, SlidersHorizontal, Utensils } from "lucide-react";
import { BasketballIcon } from "./basketball-icon";
import { categoryImage } from "./categories";
import styles from "./landing.module.css";

const pins = [
  { name: "gamingPin", Icon: Gamepad2 },
  { name: "basketballPin", Icon: BasketballIcon },
  { name: "kartPin", Icon: Flag },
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
          <div className={styles.portraits}>
            <Image src="/landing/portrait-a.webp" width={96} height={96} alt="" unoptimized />
            <Image src="/landing/portrait-b.webp" width={96} height={96} alt="" unoptimized />
          </div>
          <span className={styles.matchScore}>92% match</span>
          <p className={styles.sharedLabel}>Shared interests</p>
          <span className={styles.interest}><Gamepad2 /> Gaming</span>
          <span className={styles.interest}><Flag /> Karting</span>
        </div>

        <div className={`${styles.previewCard} ${styles.gaming}`}>
          <div className={styles.gamingPhoto}>
            <Image src={categoryImage("gaming")} fill alt="" sizes="(max-width: 600px) 35vw, (max-width: 1120px) 26vw, 250px" preload />
            <span><Gamepad2 /></span>
          </div>
          <div className={styles.gamingContent}>
            <p>Friday LAN night · 19:00</p>
            <div><span><MapPin /> Vračar Gaming Hub</span><span className={styles.mockJoin}>Join</span></div>
          </div>
        </div>

        <div className={`${styles.previewCard} ${styles.miniCard} ${styles.karting}`}>
          <div className={styles.miniPhoto}><Image src={categoryImage("karting")} fill alt="" sizes="100px" /></div>
          <div className={styles.miniCopy}>
            <p>Karting at Ada</p>
            <span>Saturday · 20:00</span>
            <span>8 spots left</span>
          </div>
          <span className={styles.miniIcon}><ChevronRight /></span>
        </div>

        <div className={`${styles.previewCard} ${styles.miniCard} ${styles.basketball}`}>
          <div className={styles.miniPhoto}><Image src={categoryImage("basketball")} fill alt="" sizes="100px" /></div>
          <div className={styles.miniCopy}>
            <p>Pickup basketball</p>
            <span>Saturday · 18:30</span>
            <span>Tašmajdan Courts</span>
          </div>
          <span className={styles.miniIcon}><Plus /></span>
        </div>
      </div>
      <figcaption className={styles.previewLabel}>Product preview <span aria-hidden="true">·</span> Fictional activities</figcaption>
    </figure>
  );
}
