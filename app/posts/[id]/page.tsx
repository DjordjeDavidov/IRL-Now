import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  cancelActivityPostAction, createCommentAction, deleteOwnPostAction, joinActivityPostAction, toggleLikeAction,
  toggleSaveAction, updateActivityPostAction, voteOnPollAction,
} from "@/actions/feed";
import { PostCard } from "@/components/post-card";
import { PlanShell } from "@/components/plans/plan-shell";
import styles from "@/components/plans/plans.module.css";
import { mapPostRecordToPost } from "@/lib/post-mappers";
import { formatDistanceToNow } from "@/lib/utils";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { activityIdPattern } from "@/server/plan-queries";
import { getVisiblePost } from "@/server/queries";
import { LocationActions } from "@/components/location/location-actions";
import { removeOwnTag } from "@/actions/moments";
import { ReportPost } from "@/components/moments/report-post";
import { ProfileSafety } from "@/components/profile/connection-controls";
import { visibleFriendTags } from "@/server/friend-tags";

export default async function PostDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [viewer, { id }] = await Promise.all([getCurrentUserOrRedirect(), params]);
  if (!activityIdPattern.test(id)) notFound();
  const record = await getVisiblePost(viewer.id, id);
  if (!record) notFound();
  const post = mapPostRecordToPost(record, viewer.id);
  const tags = (await visibleFriendTags(viewer.id, [post.id])).get(post.id) ?? [];
  const isMoment = post.type === "moment_post";

  return <PlanShell viewer={viewer}>
    <div className="mx-auto grid max-w-3xl gap-4">
      <Link className={styles.secondary} href={post.community ? `/communities/${post.community.slug}` : "/home"}>
        <ArrowLeft aria-hidden="true" />{post.community ? "Back to community" : "Back to Home"}
      </Link>
      <PostCard post={post} homePublicationTime={formatDistanceToNow(post.createdAt)} action={toggleLikeAction}
        saveAction={toggleSaveAction} commentAction={createCommentAction} voteAction={voteOnPollAction}
        joinAction={joinActivityPostAction} cancelAction={cancelActivityPostAction} deleteAction={deleteOwnPostAction}
        updateAction={updateActivityPostAction} />
      {tags.length > 0 && <section className={styles.panel} aria-label="Tagged friends">
        <p>With {tags.map((tag, index) => <span key={tag.id}>{index ? ", " : ""}
          <Link className={styles.textButton} href={`/profile/${encodeURIComponent(tag.username)}`}>{tag.name}</Link>
        </span>)}</p>
        {tags.some(({ id }) => id === viewer.id) && <form action={removeOwnTag}>
          <input type="hidden" name="postId" value={post.id} /><button className={styles.secondary}>Remove my tag</button>
        </form>}
      </section>}
      {isMoment && post.isOwner && <Link className={styles.secondary} href={`/posts/${post.id}/edit`}>Edit Moment</Link>}
      {!post.isOwner && <section className={styles.panel} aria-label="Reporting and safety"><ReportPost id={post.id} /><ProfileSafety userId={post.author.id} /></section>}
      {record.location_text && (!record.activity_id || isMoment) && <section id="place" className={styles.panel} aria-label="Post location">
        <h2>{record.location_text}</h2>
        <LocationActions address={record.location_text} credit="" external={record.invite_visibility === "PUBLIC"
          && record.communities?.visibility !== "PRIVATE" && record.users.profiles?.profile_visibility === "PUBLIC"} />
      </section>}
    </div>
  </PlanShell>;
}
