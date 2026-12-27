"use client";

import { useState, useTransition } from "react";
import { followUserAction, removeFollowerAction, unfollowUserAction } from "@/actions/profile";
import { FollowListModal } from "./follow-list-modal";
import type { ProfileFollowListUser } from "./types";
import styles from "./profile-sprint.module.css";
import buttons from "@/components/plans/plans.module.css";

export function LegacyFollowLinks({ followers, following, owner, target, followed }: {
  followers: ProfileFollowListUser[]; following: ProfileFollowListUser[]; owner: boolean; target: string; followed: boolean;
}) {
  const [mode, setMode] = useState<"followers" | "following" | null>(null);
  const [isFollowing, setFollowing] = useState(followed);
  const [followerList, setFollowerList] = useState(followers);
  const [followingList, setFollowingList] = useState(following);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const displayed = mode === "followers" ? followerList : followingList;
  return <div className={styles.actions}>
    <button type="button" className={buttons.textButton} onClick={() => setMode("followers")}>{followerList.length + Number(isFollowing) - Number(followed)} followers</button>
    <button type="button" className={buttons.textButton} onClick={() => setMode("following")}>{followingList.length} following</button>
    {!owner && <button type="button" className={buttons.textButton} disabled={pending} onClick={() => startTransition(async () => {
      const result = await (isFollowing ? unfollowUserAction : followUserAction)(target);
      if (result.ok) { setFollowing(!isFollowing); setError(""); }
      else setError(result.message ?? "Could not update the follow.");
    })}>{isFollowing ? "Unfollow" : "Follow"}</button>}
    {error && <span role="alert" className={styles.error}>{error}</span>}
    {mode && <FollowListModal
      mode={mode} isOpen title={mode === "followers" ? "Followers" : "Following"}
      isOwner={owner} users={displayed} onClose={() => setMode(null)}
      onUsersChange={mode === "followers" ? setFollowerList : setFollowingList}
      onCountChange={() => {}} removeFollowerAction={removeFollowerAction} unfollowAction={unfollowUserAction} />}
  </div>;
}
