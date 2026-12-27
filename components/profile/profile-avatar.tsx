import { getInitials } from "@/lib/utils";
import styles from "./profile-sprint.module.css";

export function ProfileAvatar({ name, image, large }: { name: string; image?: string | null; large?: boolean }) {
  return <span className={`${styles.avatar} ${large ? styles.heroAvatar : ""}`} aria-hidden="true">
    {image ? (
      // eslint-disable-next-line @next/next/no-img-element -- Existing profiles can have legacy image URLs.
      <img src={image} alt="" referrerPolicy="no-referrer" />
    ) : getInitials(name)}
  </span>;
}
