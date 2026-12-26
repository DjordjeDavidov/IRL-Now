import Link from "next/link";
import { HomeAvatar } from "@/components/home/home-media";
import styles from "./plans.module.css";

type Person = {
  id: string;
  username: string;
  profiles: { full_name: string; avatar_url: string | null } | null;
};

export function PlanHost({ host }: { host: Person | null }) {
  if (!host) return <p className={styles.muted}>Hosted by an IRL Now member</p>;
  const name = host.profiles?.full_name || host.username;
  return (
    <Link className={styles.host} href={`/profile/${host.username}`}>
      <HomeAvatar url={host.profiles?.avatar_url} name={name} />
      <span>Hosted by <strong>{name}</strong></span>
    </Link>
  );
}

export function PlanPeople({ host, people, roster = false, historical = false }: {
  host: Person | null; people: Person[]; roster?: boolean; historical?: boolean;
}) {
  const entries = host ? [{ person: host, role: "Host" }, ...people.map((person) => ({ person, role: historical ? "Signed up" : "Going" }))]
    : people.map((person) => ({ person, role: historical ? "Signed up" : "Going" }));
  if (entries.length === 0) return <p className={styles.muted}>No participant profiles to display.</p>;
  return (
    <ul className={roster ? styles.roster : styles.avatarStack} aria-label="Visible participant profiles">
      {entries.map(({ person, role }) => {
        const name = person.profiles?.full_name || person.username;
        return (
          <li key={person.id}>
            <Link href={`/profile/${person.username}`} aria-label={`${name}, ${role}`} title={name}>
              <HomeAvatar url={person.profiles?.avatar_url} name={name} />
              {roster && <strong>{name}</strong>}
            </Link>
            {roster && <span className={role === "Host" ? styles.tag : historical ? styles.statusMuted : styles.going}>{role}</span>}
          </li>
        );
      })}
    </ul>
  );
}
