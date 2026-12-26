import { CalendarDays, Camera, Clapperboard, Coffee, Gamepad2, Mountain, Music2, Users, Utensils } from "lucide-react";
import styles from "./home.module.css";

export function HomeAvatar({ name, url }: { name: string; url?: string | null }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  return (
    <span aria-hidden="true" className={styles.avatar}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img alt="" src={url} loading="lazy" />
      ) : initials}
    </span>
  );
}

function activityIcon(category = "") {
  if (/gam|board/i.test(category)) return <Gamepad2 />;
  if (/food|sushi|dining|cook/i.test(category)) return <Utensils />;
  if (/coffee|café/i.test(category)) return <Coffee />;
  if (/hike|hiking|outdoor/i.test(category)) return <Mountain />;
  if (/film|cinema|movie/i.test(category)) return <Clapperboard />;
  if (/music|concert/i.test(category)) return <Music2 />;
  if (/photo/i.test(category)) return <Camera />;
  return <CalendarDays />;
}

export function HomeThumbnail({ url, category, community }: { url?: string | null; category?: string; community?: boolean }) {
  return (
    <span aria-hidden="true" className={styles.thumbnail}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img alt="" src={url} loading="lazy" />
      ) : community ? <Users /> : activityIcon(category)}
    </span>
  );
}
