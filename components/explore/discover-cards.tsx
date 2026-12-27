import Link from "next/link";
import { ArrowRight, CalendarDays, MapPin, Users } from "lucide-react";
import { PlanCover } from "@/components/plans/plan-media";
import { formatDiscoverDate, type DiscoverCommunity, type DiscoverPerson, type DiscoverPlan } from "@/lib/discover";
import styles from "./discover.module.css";

export function planDiscoverLink(id: string, back: string) {
  return `/activity/${id}?discover=${encodeURIComponent(back)}`;
}

export function DiscoverPlanCard({ plan, zone, back }: { plan: DiscoverPlan; zone: string; back: string }) {
  return <Link href={planDiscoverLink(plan.id, back)} className={styles.card} prefetch={false}>
    <PlanCover category={plan.categorySlug} url={plan.image} className={styles.cardCover} />
    <div className={styles.cardText}>
      <p className={styles.context}>{plan.category}</p>
      <h3>{plan.title}</h3>
      <p><CalendarDays aria-hidden="true" />{formatDiscoverDate(plan.startsAt, zone)}</p>
      {(plan.venue || plan.city) && <p><MapPin aria-hidden="true" />{[plan.venue, plan.city].filter(Boolean).join(", ")}</p>}
      <p><Users aria-hidden="true" />{plan.count}{plan.capacity === null ? " going" : `/${plan.capacity} going`}
        {plan.full && <span className={styles.badge}>Full</span>}
        {plan.participation && <span className={styles.badge}>{plan.participation}</span>}
      </p>
    </div>
    <span className={styles.cardArrow}><ArrowRight aria-hidden="true" /></span>
  </Link>;
}

export function DiscoverPersonCard({ person }: { person: DiscoverPerson }) {
  return <Link href={`/profile/${person.username}`} className={`${styles.card} ${styles.person}`} prefetch={false}>
    <span className={styles.avatar}>
      {person.image ? (
        // eslint-disable-next-line @next/next/no-img-element -- User avatars can use existing validated or legacy image URLs.
        <img src={person.image} alt="" loading="lazy" referrerPolicy="no-referrer" />
      ) : person.name.charAt(0).toUpperCase()}
    </span>
    <div className={styles.cardText}>
      <h3>{person.name}</h3>
      <p>{person.city ?? `@${person.username}`}</p>
      {person.interests.length > 0 && <ul aria-label="Shared interests" className={styles.interests}>
        {person.interests.map((name) => <li key={name}>{name}</li>)}
      </ul>}
    </div>
    <span className={styles.match} data-tier={person.match >= 85 ? "high" : person.match >= 70 ? "medium" : "low"}>{person.match}% match</span>
    <span className={styles.cardArrow}><ArrowRight aria-hidden="true" /></span>
  </Link>;
}

export function DiscoverCommunityCard({ community }: { community: DiscoverCommunity }) {
  return <Link href={`/communities/${community.slug}`} className={styles.card} prefetch={false}>
    <PlanCover url={community.image} className={styles.cardCover} />
    <div className={styles.cardText}>
      <p className={styles.context}>{community.category}</p>
      <h3>{community.name}</h3>
      <p><Users aria-hidden="true" />{community.count} {community.count === 1 ? "member" : "members"}</p>
      {community.description && <p className={styles.excerpt}>{community.description}</p>}
    </div>
    <span className={styles.cardArrow}><ArrowRight aria-hidden="true" /></span>
  </Link>;
}
