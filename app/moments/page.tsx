import Link from "next/link";
import { redirect } from "next/navigation";
import {
  cancelActivityPostAction, createCommentAction, deleteOwnPostAction, joinActivityPostAction, toggleLikeAction,
  toggleSaveAction, updateActivityPostAction, voteOnPollAction,
} from "@/actions/feed";
import { PlanHeading, PlanShell } from "@/components/plans/plan-shell";
import buttons from "@/components/plans/plans.module.css";
import { PostCard } from "@/components/post-card";
import styles from "@/components/moments/moments.module.css";
import { cityById, cityForVenue, discoverCities } from "@/lib/discover";
import { mapPostRecordToPost } from "@/lib/post-mappers";
import { formatDistanceToNow } from "@/lib/utils";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { signedInDestination } from "@/server/onboarding";
import { getMomentFeed } from "@/server/queries";

export const metadata = { title: "Moments | IRL Now" };

export default async function MomentsPage({ searchParams }: { searchParams: Promise<{ city?: string; tab?: string }> }) {
  const [viewer, params] = await Promise.all([getCurrentUserOrRedirect(), searchParams]);
  if (!viewer.profile?.full_name) redirect(await signedInDestination(viewer.id, null));
  const city = cityById(params.city) ?? cityForVenue(viewer.profile.city, viewer.profile.country) ?? discoverCities[0];
  const connections = params.tab === "connections";
  const records = await getMomentFeed(viewer.id, city.id, connections);
  return <PlanShell viewer={viewer}><div className={styles.page}>
    <PlanHeading title="Moments" back={`/explore?view=map&layer=moments&city=${city.id}`} />
    <div className={styles.actions}>
      <Link className={connections ? buttons.secondary : buttons.primary} aria-current={connections ? undefined : "page"} href={`/moments?city=${city.id}`}>Nearby</Link>
      <Link className={connections ? buttons.primary : buttons.secondary} aria-current={connections ? "page" : undefined} href={`/moments?city=${city.id}&tab=connections`}>Connections</Link>
      {records && <Link className={buttons.secondary} href="/create?type=moment&from=moments">Create Moment</Link>}
    </div>
    {!connections && <form className={styles.actions}>
      <label>City <select name="city" defaultValue={city.id}>{discoverCities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <button className={buttons.textButton}>Apply</button>
      <Link className={buttons.textButton} href={`/explore?view=map&city=${city.id}&layer=moments`}>View map</Link>
    </form>}
    {records && records.length > 1 && <div className={styles.momentStrip} aria-label="Recent Moments">
      {records.slice(0, 5).map((moment) => <Link key={moment.id} href={`/posts/${moment.id}`}>
        {moment.image_url && (
          // eslint-disable-next-line @next/next/no-img-element -- Same-origin authenticated media.
          <img src={moment.image_url} alt="" />
        )}
        <span>{moment.content || moment.location_text || "View Moment"}</span>
      </Link>)}
    </div>}
    {records === null ? <p role="status">Moments are temporarily unavailable.</p>
      : records.length === 0 ? <p role="status">{connections ? "No Moments from your connections yet." : `No Moments shared near ${city.name} yet.`}</p>
        : <div className={styles.grid}>{records.map((record) => <PostCard key={record.id} post={mapPostRecordToPost(record, viewer.id)}
          homePublicationTime={formatDistanceToNow(record.created_at)} action={toggleLikeAction} saveAction={toggleSaveAction}
          commentAction={createCommentAction} voteAction={voteOnPollAction} joinAction={joinActivityPostAction}
          cancelAction={cancelActivityPostAction} deleteAction={deleteOwnPostAction} updateAction={updateActivityPostAction} />)}</div>}
  </div></PlanShell>;
}
