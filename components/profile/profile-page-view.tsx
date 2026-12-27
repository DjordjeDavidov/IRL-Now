import Link from "next/link";
import { MapPin } from "lucide-react";
import {
  cancelActivityPostAction, createCommentAction, deleteOwnPostAction, joinActivityPostAction,
  toggleSaveAction, toggleLikeAction, updateActivityPostAction, voteOnPollAction,
} from "@/actions/feed";
import { MessageCreatorButton } from "@/components/activity/message-creator-button";
import { MatchBadge } from "@/components/match-badge";
import { PlanShell } from "@/components/plans/plan-shell";
import buttons from "@/components/plans/plans.module.css";
import { mapPostRecordToPost } from "@/lib/post-mappers";
import { connectionCount, profileConnection } from "@/server/connections";
import type { getCurrentUserOrRedirect } from "@/server/auth";
import type { getProfilePageData } from "@/server/queries";
import { ConnectionControls, ProfileSafety } from "./connection-controls";
import { LegacyFollowLinks } from "./legacy-follow-links";
import { ProfileAvatar } from "./profile-avatar";
import { ProfileContent } from "./profile-content";
import styles from "./profile-sprint.module.css";

export function profileTab(value?: string) {
  switch (value) {
    case "posts": case "media": case "invites": case "communities": case "activity": case "saved": return value;
    default: return "all";
  }
}

export async function ProfilePageView({ viewer, data, tab }: {
  viewer: Awaited<ReturnType<typeof getCurrentUserOrRedirect>>;
  data: NonNullable<Awaited<ReturnType<typeof getProfilePageData>>>;
  tab: ReturnType<typeof profileTab>;
}) {
  const { user, communities, activities } = data;
  const owner = viewer.id === user.id;
  const [count, state] = await Promise.all([
    owner ? connectionCount(viewer.id) : null, owner ? null : profileConnection(viewer.id, user.id),
  ]);
  const name = user.profile?.full_name ?? user.username;
  const city = [user.profile?.city, user.profile?.country].filter(Boolean).join(", ");
  const interestNames = owner ? user.user_interests.map(({ interests }) => interests.name) : data.sharedInterests;
  const profilePath = owner ? "/profile" : `/profile/${user.username}`;
  return <PlanShell viewer={viewer}>
    <div className={styles.page}>
      <header className={styles.panel}>
        {user.profile?.cover_url && <div className={styles.cover}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Profile covers may use existing legacy URLs. */}
          <img src={user.profile.cover_url} alt="" referrerPolicy="no-referrer" />
        </div>}
        <div className={styles.identity}>
          <div className={styles.personTitle}>
            <ProfileAvatar name={name} image={user.profile?.avatar_url} large />
            <div><h1>{name}</h1><p className={styles.meta}>@{user.username}</p>
              {city && <p className={styles.meta}><MapPin size={14} aria-hidden="true" className="inline" /> {city}</p>}
            </div>
          </div>
          <div className={styles.actions}>
            {owner ? <>
              <Link href="/profile/edit" className={buttons.primary}>Edit profile</Link>
              <Link href="/settings" className={buttons.secondary}>Settings</Link>
            </> : <>
              <ConnectionControls userId={user.id} state={state} />
              <MessageCreatorButton creatorId={user.id} className={buttons.secondary} label="Message" />
            </>}
          </div>
        </div>
        {user.profile?.bio && <p className={styles.bio}>{user.profile.bio}</p>}
        {user.cautionBanner && <p className={styles.notice}>{user.cautionBanner}</p>}
        <div className={styles.links}>
          {owner ? <>
            <Link href="/profile/connections">{count === null ? "Connections" : `${count} ${count === 1 ? "connection" : "connections"}`}</Link>
            <Link href="/my-plans">My plans</Link>
            <Link href="/business/manage">Business profiles</Link>
          </> : user.matchScore != null && <Link href={`${profilePath}/match`}><MatchBadge score={user.matchScore} /> Match details</Link>}
          <Link href={`${profilePath}?tab=communities`}>Communities</Link>
          <LegacyFollowLinks key={`${user.id}:${user.isFollowedByViewer}:${data.followers.length}:${data.following.length}`}
            followers={data.followers} following={data.following} owner={owner} target={user.id} followed={user.isFollowedByViewer} />
        </div>
      </header>
      <div className={styles.columns}>
        <div className={styles.stack}>
          <section className={styles.panel}>
            <h2>{owner ? "Interests" : "Shared interests"}</h2>
            {interestNames.length ? <ul className={styles.chips}>{interestNames.map((interest) => <li key={interest}>{interest}</li>)}</ul>
              : <p className={styles.meta}>{owner ? "Add interests in Edit profile." : "No shared interests listed."}</p>}
          </section>
          <ProfileContent activities={activities} cancelAction={cancelActivityPostAction} commentAction={createCommentAction}
            communities={communities} deleteAction={deleteOwnPostAction} initialTab={tab} isOwner={owner}
            joinAction={joinActivityPostAction} likeAction={toggleLikeAction} likedPosts={data.likedPosts.map((post) => mapPostRecordToPost(post, viewer.id))}
            posts={data.posts.map((post) => mapPostRecordToPost(post, viewer.id))} saveAction={toggleSaveAction}
            savedPosts={data.savedPosts.map((post) => mapPostRecordToPost(post, viewer.id))} updateAction={updateActivityPostAction} user={user} voteAction={voteOnPollAction} />
        </div>
        <aside className={styles.stack}>
          <section className={styles.panel}>
            <h2>{owner ? "Communities" : "Shared communities"}</h2>
            {(owner ? communities : data.sharedCommunities).slice(0, 6).map(({ slug, name }) => <div className={styles.row} key={slug}>
              <Link className={styles.textLink} href={`/communities/${slug}`}>{name}</Link>
            </div>)}
            {(owner ? communities : data.sharedCommunities).length === 0 && <p className={styles.meta}>{owner ? "No communities yet." : "No visible shared communities."}</p>}
          </section>
          {!owner && <section className={styles.panel}>
            <h2>Public plans</h2>
            {activities.slice(0, 6).map(({ id, title }) => <div className={styles.row} key={id}><Link className={styles.textLink} href={`/activity/${id}`}>{title}</Link></div>)}
            {activities.length === 0 && <p className={styles.meta}>No public plans to show.</p>}
            <ProfileSafety userId={user.id} />
          </section>}
        </aside>
      </div>
    </div>
  </PlanShell>;
}
