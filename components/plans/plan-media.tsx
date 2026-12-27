import { CalendarDays, MapPin } from "lucide-react";
import { formatPlanDate } from "@/lib/plans";
import styles from "./plans.module.css";

export function categoryPhoto(category?: string | null) {
  if (!category) return null;
  if (/kart|rac(?:e|ing)|motor/i.test(category)) return "/landing/karting.webp";
  if (/basketball|sport|fitness/i.test(category)) return "/landing/basketball.webp";
  if (/tennis/i.test(category)) return "/landing/tennis.webp";
  if (/gam(?:e|ing)|esport/i.test(category)) return "/landing/gaming.webp";
  if (/film|cinema|movie/i.test(category)) return "/landing/movies.webp";
  if (/music|concert/i.test(category)) return "/landing/music.webp";
  if (/outdoor|hik(?:e|ing)|travel|adventure/i.test(category)) return "/landing/hiking.webp";
  if (/food|cook|drink|dining/i.test(category)) return "/landing/food.webp";
  if (/language/i.test(category)) return "/landing/language.webp";
  return null;
}

export function PlanCover({ url, category, className = "" }: {
  url?: string | null; category?: string | null; className?: string;
}) {
  const photo = url || categoryPhoto(category);
  return (
    <div className={`${styles.cover} ${className}`} aria-hidden="true">
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" />
      ) : <CalendarDays />}
    </div>
  );
}

export function PlanFacts({ date, venue, city, country }: {
  date: Date; venue: string | null; city: string | null; country?: string | null;
}) {
  const location = [venue, city, country].filter(Boolean).join(" · ");
  return (
    <div className={styles.facts}>
      <p><CalendarDays aria-hidden="true" /><time dateTime={date.toISOString()}>{formatPlanDate(date)}</time></p>
      {location && <p><MapPin aria-hidden="true" />{location}</p>}
    </div>
  );
}
