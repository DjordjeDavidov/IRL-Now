import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarDays, MapPin } from "lucide-react";
import { MatchBadge } from "@/components/match-badge";
import { PlanCover } from "@/components/plans/plan-media";
import { PlanHeading, PlanShell } from "@/components/plans/plan-shell";
import { ConnectionControls } from "@/components/profile/connection-controls";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import styles from "@/components/profile/profile-sprint.module.css";
import { formatPlanDate } from "@/lib/plans";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { profileConnection } from "@/server/connections";
import { getProfilePageDataByUsername } from "@/server/queries";

export default async function MatchPage({ params }: { params: Promise<{ username: string }> }) {
  const [viewer, { username }] = await Promise.all([getCurrentUserOrRedirect(), params]);
  const data = await getProfilePageDataByUsername(viewer.id, username);
  if (!data || data.user.matchScore == null) notFound();
  const name = data.user.profile?.full_name ?? data.user.username;
  const viewerName = viewer.profile?.full_name ?? viewer.username;
  const status = await profileConnection(viewer.id, data.user.id);
  return <PlanShell viewer={viewer}><div className={styles.page}>
    <PlanHeading title={`Your match with ${name}`} back={`/profile/${data.user.username}`} />
    <section className={styles.panel}>
      <div className={styles.matchPeople}>
        <div className={styles.personTitle}>
          <ProfileAvatar name={viewerName} image={viewer.profile?.avatar_url} />
          <div><strong>{viewerName}</strong><p className={styles.meta}>@{viewer.username}</p></div>
        </div>
        <MatchBadge score={data.user.matchScore} />
        <div className={styles.personTitle}>
          <ProfileAvatar name={name} image={data.user.profile?.avatar_url} />
          <div><strong>{name}</strong><p className={styles.meta}>@{data.user.username}</p></div>
        </div>
      </div>
      <p className={styles.bio}>Based on signals such as interests, communities, activity preferences and location.</p>
    </section>
    <section className={styles.panel}>
      <h2>Shared interests</h2>
      {data.sharedInterests.length ? <ul className={styles.chips}>{data.sharedInterests.map((interest) => <li key={interest}>{interest}</li>)}</ul>
        : <p className={styles.meta}>No shared interests listed.</p>}
    </section>
    <div className={styles.columns}>
      <section className={styles.panel}>
        <h2>Shared communities</h2>
        {data.sharedCommunities.map(({ slug, name, cover_url }) => <Link className={styles.row} key={slug} href={`/communities/${slug}`}>
          <div className={styles.rowName}><PlanCover url={cover_url} className={styles.matchPhoto} /><strong>{name}</strong></div><ArrowRight size={18} aria-hidden="true" />
        </Link>)}
        {!data.sharedCommunities.length && <p className={styles.meta}>No visible shared communities.</p>}
      </section>
      <section className={styles.panel}>
        <h2>Shared public plans</h2>
        {data.sharedActivities.map(({ id, title, city, start_time, image_url }) => <Link className={styles.row} key={id} href={`/activity/${id}`}>
          <div className={styles.rowName}><PlanCover url={image_url} className={styles.matchPhoto} />
            <div><strong>{title}</strong>
              <p className={styles.meta}><CalendarDays size={13} className="inline" aria-hidden="true" /> {formatPlanDate(start_time)}</p>
              {city && <p className={styles.meta}><MapPin size={13} className="inline" aria-hidden="true" /> {city}</p>}
            </div>
          </div><ArrowRight size={18} aria-hidden="true" />
        </Link>)}
        {!data.sharedActivities.length && <p className={styles.meta}>No shared public plans.</p>}
      </section>
    </div>
    <ConnectionControls userId={data.user.id} state={status} />
  </div></PlanShell>;
}
