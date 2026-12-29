"use server";
import { verifiedLocation } from "@/server/location-service";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { initialInteractionState, InteractionState } from "@/lib/interaction-state";
import { destroySession } from "@/lib/session";
import { commentSchema, FormState, fromZodError, postSchema } from "@/lib/validation";
import { composerTime, readCreateType } from "@/lib/create-content";
import { getImageUploadError } from "@/lib/image-upload";
import { invite_visibility } from "@/lib/prisma-generated";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { activityWithHost, managePlan, revalidatePlanSurfaces } from "@/server/plan-mutations";
import { invalidateDiscoverMap } from "@/server/discover-map-invalidation";
import { changeActivityParticipation } from "@/server/activity-participation";
import { activityIdPattern } from "@/server/plan-queries";
import { visiblePostWhere } from "@/server/content-access";
import { findCreateCommunity, linkablePlanWhere } from "@/server/create-queries";
import { supportedPostPhoto, uploadPrivatePostPhoto } from "@/server/post-media";
import { uploadImage } from "@/server/storage";

function refreshPostSurfaces() {
  revalidatePath("/home");
  revalidatePath("/moments");
  revalidatePath("/profile");
  revalidatePath("/explore");
  revalidatePath("/communities/[slug]", "page");
  revalidatePath("/profile/[username]", "page");
  revalidatePath("/posts/[id]", "page");
}

async function getOwnedPost(postId: string, userId: string) {
  if (!activityIdPattern.test(postId)) return null;
  return prisma.posts.findFirst({
    where: visiblePostWhere(userId, { id: postId, author_id: userId }),
    include: {
      activities: true,
    },
  });

}

export async function createPostAction(_: FormState, formData: FormData): Promise<FormState> {
  const currentUser = await getCurrentUserOrRedirect();
  const image = formData.get("image");
  const imageError = image instanceof File && image.size > 0 ? getImageUploadError(image) : null;

  if (imageError) {
    return {
      message: "Please fix the highlighted fields.",
      errors: {
        image: [imageError],
      },
      success: false,
    };
  }

  const pollOptions = formData
    .getAll("pollOptions")
    .map((value) => String(value).trim())
    .filter(Boolean);
  const getTextValue = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : "";
  };
  const getOptionalTextValue = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : undefined;
  };
  const maxParticipantsValue = getTextValue("maxParticipants");
  const parsed = postSchema.safeParse({
    postType: String(formData.get("postType") || "standard_post"),
    hasImage: image instanceof File && image.size > 0,
    inviteVisibility: String(formData.get("inviteVisibility") || "public"),
    communityId: getTextValue("communityId"),
    activityId: getOptionalTextValue("activityId"),
    title: getTextValue("title"),
    content: getTextValue("content"),
    locationText: getTextValue("locationText"),
    startsAt: getTextValue("startsAt"),
    maxParticipants: maxParticipantsValue,
    pollQuestion: getTextValue("pollQuestion"),
    pollEndsAt: getTextValue("pollEndsAt"),
    pollOptions,
  });

  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const legacyPlan = parsed.data.postType === "invite_post" || parsed.data.postType === "activity_post";
  const receipt = getTextValue("locationReceipt");
  const sharedLocation = receipt ? verifiedLocation(receipt, currentUser.id, "place") : null;
  if (receipt && sharedLocation?.address !== parsed.data.locationText) {
    return { message: "Choose the location again, or enter it manually.", errors: { locationText: ["The selected location expired or changed."] } };
  }
  const inviteVisibility = parsed.data.postType !== "activity_post" && parsed.data.inviteVisibility === "followers_friends"
    ? invite_visibility.FOLLOWERS_FRIENDS
    : invite_visibility.PUBLIC;
  const isUnified = formData.has("composerType");
  const composerType = readCreateType(formData.get("composerType"));
  const postTime = isUnified && (composerType === "post" || composerType === "alert")
    ? composerTime(composerType, getTextValue("contentTime")) : null;
  const deadline = isUnified && composerType === "poll" ? composerTime("poll", getTextValue("pollDeadline")) : null;
  if (isUnified && (composerType === "post" || composerType === "alert") && getTextValue("contentTime") && !postTime) {
    return { message: "Choose a valid date and time.", errors: { contentTime: ["Choose a valid date and time."] } };
  }
  if (isUnified && composerType === "poll" && getTextValue("pollDeadline") && (!deadline || deadline.getTime() <= Date.now())) {
    return { message: "Choose a future voting deadline.", errors: { pollDeadline: ["Choose a future voting deadline."] } };
  }
  const postId = randomUUID();

  try {
    if (parsed.data.communityId && !activityIdPattern.test(parsed.data.communityId)) {
      return { message: "Choose a valid community." };
    }
    const targetCommunity = parsed.data.communityId
      ? await findCreateCommunity(currentUser.id, { id: parsed.data.communityId }) : null;
    if (parsed.data.communityId && !targetCommunity) {
      return { message: "You need to be a community member to publish there." };
    }

    let linkedPlanId: string | undefined;
    if (!legacyPlan && parsed.data.activityId) {
      const linkedPlan = parsed.data.postType === "standard_post" && activityIdPattern.test(parsed.data.activityId)
        ? await prisma.activities.findFirst({
          where: { id: parsed.data.activityId, ...linkablePlanWhere(currentUser.id, targetCommunity?.id ?? null) },
          select: { id: true, invite_visibility: true },
        }) : null;
      if (!linkedPlan || (inviteVisibility === "PUBLIC" && linkedPlan.invite_visibility !== "PUBLIC")) {
        return { message: "Choose a plan you host with a compatible audience.", errors: { activityId: ["This plan is unavailable for this audience."] } };
      }
      linkedPlanId = linkedPlan.id;
    }

    const restricted = inviteVisibility !== "PUBLIC" || targetCommunity?.visibility === "PRIVATE" || currentUser.profile?.profile_visibility === "PRIVATE";
    let imagePayload: { path: string; url: string } | undefined;
    if (image instanceof File && image.size > 0) {
      if ((restricted || isUnified) && !supportedPostPhoto(image.type)) {
        return { message: "Choose a JPG, PNG, or WebP photo.", errors: { image: ["Choose a JPG, PNG, or WebP photo."] } };
      }
      if (restricted && legacyPlan) {
        return { message: "Restricted plans use category artwork." };
      }
      const photo = restricted
        ? await uploadPrivatePostPhoto(postId, image)
        : await uploadImage({ file: image, userId: currentUser.id, kind: "post" });
      if (!photo) {
        return { message: "Private photo storage is unavailable. You can keep editing or remove the photo." };
      }
      imagePayload = photo;
    }

    let activityId = linkedPlanId;

    if (parsed.data.postType === "invite_post" || parsed.data.postType === "activity_post") {
      activityId = parsed.data.activityId || undefined;
      if (activityId) {
        const existingActivity = await prisma.activities.findUnique({
          where: { id: activityId },
        });

        if (!existingActivity || existingActivity.creator_id !== currentUser.id ||
            existingActivity.community_id !== (targetCommunity?.id ?? null)) {
          return {
            message: "You can only attach activities you created for this audience.",
            success: false,
          };
        }

        if (existingActivity.invite_visibility !== (parsed.data.postType === "invite_post" ? inviteVisibility : "PUBLIC")) {
          return { message: "The post audience must match the existing activity.", success: false };
        }
      } else {
        const startsAt = parsed.data.startsAt ? new Date(parsed.data.startsAt) : null;

        if (!startsAt || !Number.isFinite(startsAt.getTime())) {
          return {
            message: "Invite and activity posts need a valid date and time.",
            success: false,
          };
        }

        const createdActivity = await prisma.activities.create({
          data: activityWithHost({
            creator_id: currentUser.id,
            community_id: targetCommunity?.id,
            title: parsed.data.title ?? "Untitled activity",
            description: parsed.data.content ?? "",
            location_text: parsed.data.locationText,
            ...(sharedLocation && { city: sharedLocation.city, country: sharedLocation.country }),
            start_time: startsAt,
            max_participants: parsed.data.maxParticipants,
            image_path: imagePayload?.path,
            image_url: imagePayload?.url,
            invite_visibility:
              parsed.data.postType === "invite_post" ? inviteVisibility : invite_visibility.PUBLIC,
          }),
        });

        activityId = createdActivity.id;
      }
    }

    const data = {
        id: postId,
        author_id: currentUser.id,
        community_id: targetCommunity?.id ?? (parsed.data.postType === "community_post" ? parsed.data.communityId : undefined),
        activity_id: activityId,
        invite_visibility: inviteVisibility,
        post_type:
          parsed.data.postType === "alert_post"
            ? "ALERT_POST"
            : parsed.data.postType === "invite_post"
            ? "INVITE_POST"
            : parsed.data.postType === "poll_post"
              ? "POLL_POST"
              : parsed.data.postType === "community_post"
                ? "COMMUNITY_POST"
                : parsed.data.postType === "activity_post"
                  ? "ACTIVITY_POST"
                  : targetCommunity?.id
                    ? "COMMUNITY_POST"
                  : "STANDARD_POST",
        title: parsed.data.title,
        content: parsed.data.content ?? "",
        image_path: imagePayload?.path,
        image_url: imagePayload?.url,
        location_text: parsed.data.locationText,
        starts_at: postTime ?? (parsed.data.startsAt ? new Date(parsed.data.startsAt) : undefined),
        max_participants: parsed.data.maxParticipants,
        poll_question: parsed.data.postType === "poll_post" ? parsed.data.pollQuestion : undefined,
        poll_ends_at: deadline ?? (
          parsed.data.postType === "poll_post" && parsed.data.pollEndsAt
            ? new Date(parsed.data.pollEndsAt)
            : undefined),
        poll_options:
          parsed.data.postType === "poll_post"
            ? {
                create: parsed.data.pollOptions.map((option, index) => ({
                  label: option,
                  position: index,
                })),
              }
            : undefined,
    } satisfies import("@prisma/client").Prisma.postsUncheckedCreateInput;
    if (formData.has("friend_tags") && (parsed.data.postType === "standard_post" || parsed.data.postType === "community_post")) {
      const [{ readFriendTags, saveFriendTags }, { hasSocialFeed }] = await Promise.all([
        import("@/server/friend-tags"), import("@/server/social-schema"),
      ]);
      const ids = readFriendTags(formData.getAll("friend_tags"));
      if (!ids || !await hasSocialFeed()) return { message: "Friend tags are unavailable." };
      await prisma.$transaction(async (tx) => {
        await tx.posts.create({ data });
        await saveFriendTags(tx, currentUser.id, postId, ids);
      });
      revalidatePath("/activity");
    } else await prisma.posts.create({ data });

    if (activityId) await revalidatePlanSurfaces(activityId);
    else refreshPostSurfaces();

    if (targetCommunity?.slug) {
      revalidatePath(`/communities/${targetCommunity.slug}`);
    }
  } catch {
    return {
      message: "Could not create your post.",
      success: false,
    };
  }

  return {
    message: "Published successfully.",
    errors: {},
    success: true,
    redirectTo: `/posts/${postId}`,
  };
}

export async function publishContentAction(state: FormState, form: FormData): Promise<FormState> {
  const type = readCreateType(form.get("composerType"));
  if (type === "plan" || type === "moment") return { message: "Choose a supported content type." };
  form.set("postType", type === "post" ? "standard_post" : `${type}_post`);
  for (const field of ["startsAt", "pollEndsAt", "maxParticipants"]) form.delete(field);
  const result = await createPostAction(state, form);
  if (result.success && result.redirectTo) redirect(result.redirectTo);
  return result;
}

export async function toggleLikeAction(formData: FormData) {
  const currentUser = await getCurrentUserOrRedirect();
  const postId = String(formData.get("postId"));

  if (!await prisma.posts.findFirst({
    where: visiblePostWhere(currentUser.id, { id: postId }), select: { id: true },
  })) return;

  const existing = await prisma.post_likes.findUnique({
    where: {
      post_id_user_id: {
        post_id: postId,
        user_id: currentUser.id,
      },
    },
  });

  if (existing) {
    await prisma.post_likes.delete({
      where: {
        post_id_user_id: {
          post_id: postId,
          user_id: currentUser.id,
        },
      },
    });
  } else {
    await prisma.post_likes.create({
      data: {
        post_id: postId,
        user_id: currentUser.id,
      },
    });
  }

  refreshPostSurfaces();
}

export async function toggleSaveAction(formData: FormData) {
  const currentUser = await getCurrentUserOrRedirect();
  const postId = String(formData.get("postId"));

  const post = await prisma.posts.findFirst({
    where: visiblePostWhere(currentUser.id, { id: postId }), select: { activity_id: true },
  });
  if (!post) return;

  const existing = await prisma.post_saves.findUnique({
    where: {
      post_id_user_id: {
        post_id: postId,
        user_id: currentUser.id,
      },
    },
  });

  if (existing) {
    await prisma.post_saves.delete({
      where: {
        post_id_user_id: {
          post_id: postId,
          user_id: currentUser.id,
        },
      },
    });
  } else {
    await prisma.post_saves.create({
      data: {
        post_id: postId,
        user_id: currentUser.id,
      },
    });
  }

  if (post.activity_id) await revalidatePlanSurfaces(post.activity_id);
  else refreshPostSurfaces();
}

export async function createCommentAction(
  _: InteractionState = initialInteractionState,
  formData: FormData,
): Promise<InteractionState> {
  const currentUser = await getCurrentUserOrRedirect();
  const parsed = commentSchema.safeParse({
    postId: formData.get("postId"),
    content: formData.get("content"),
  });

  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message ?? "Could not add your comment.";

    return {
      status: "error",
      message: firstError,
    };
  }

  const parent = String(formData.get("parentId") ?? "");
  const { hasSocialFeed } = await import("@/server/social-schema");
  const social = await hasSocialFeed();
  if (parent && (!social || !activityIdPattern.test(parent))) return { status: "error", message: "That comment is unavailable." };
  try {
    const saved = await prisma.$transaction(async (tx) => {
      const { visibleProfileWhere } = await import("@/server/content-access");
      await tx.$queryRaw`SELECT id FROM public.posts WHERE id = ${parsed.data.postId}::uuid FOR UPDATE`;
      const post = await tx.posts.findFirst({ where: visiblePostWhere(currentUser.id, { id: parsed.data.postId }),
        select: { id: true, author_id: true } });
      if (!post) return false;
      const target = parent ? await tx.post_comments.findFirst({ where: { id: parent, post_id: post.id,
        reply_link: { is: null }, users: { is: visibleProfileWhere(currentUser.id) },
      }, select: { user_id: true } }) : null;
      if (parent && !target) return false;
      await tx.post_comments.create({ data: { post_id: post.id, user_id: currentUser.id, content: parsed.data.content,
        ...(parent && { reply_link: { create: { parent_id: parent } } }),
      } });
      if (social) for (const user_id of new Set([post.author_id, target?.user_id ?? post.author_id])) {
        if (user_id === currentUser.id || !await tx.posts.findFirst({ where: visiblePostWhere(user_id, { id: post.id }), select: { id: true } })) continue;
        const prior = await tx.notifications.count({ where: { user_id, actor_id: currentUser.id, type: "POST_COMMENTED", related_post_id: post.id, read: false } });
        if (!prior) await tx.notifications.create({ data: { user_id, actor_id: currentUser.id, type: "POST_COMMENTED", related_post_id: post.id,
          title: parent ? "A new reply" : "A new comment on your post" } });
      }
      return true;
    });
    if (!saved) return { status: "error", message: "That post or comment is unavailable." };
  } catch {
    return { status: "error", message: "Could not add your comment. Try again." };
  }

  refreshPostSurfaces();
  revalidatePath("/activity");

  return {
    status: "success",
    message: "Comment added.",
  };
}

export async function voteOnPollAction(
  _: InteractionState = initialInteractionState,
  formData: FormData,
): Promise<InteractionState> {
  const currentUser = await getCurrentUserOrRedirect();
  const postId = String(formData.get("postId"));
  const optionId = String(formData.get("optionId"));
  const post = await prisma.posts.findFirst({
    where: visiblePostWhere(currentUser.id, { id: postId }),
    include: {
      poll_options: {
        select: {
          id: true,
        },
      },
    },
  });

  if (!post || post.post_type !== "POLL_POST") {
    return {
      status: "error",
      message: "That poll is not available anymore.",
    };
  }

  if (post.poll_ends_at && post.poll_ends_at.getTime() < Date.now()) {
    return {
      status: "error",
      message: "This poll has already closed.",
    };
  }

  if (!post.poll_options.some((option) => option.id === optionId)) {
    return {
      status: "error",
      message: "That poll option is invalid.",
    };
  }

  const existingVote = await prisma.poll_votes.findUnique({
    where: {
      post_id_user_id: {
        post_id: postId,
        user_id: currentUser.id,
      },
    },
  });

  if (existingVote) {
    refreshPostSurfaces();
    return {
      status: "error",
      message: "You already voted on this poll.",
    };
  }

  await prisma.poll_votes.create({
    data: {
      post_id: postId,
      option_id: optionId,
      user_id: currentUser.id,
    },
  });

  refreshPostSurfaces();

  return {
    status: "success",
    message: "Vote recorded.",
  };
}

export async function joinActivityPostAction(
  _: InteractionState = initialInteractionState,
  formData: FormData,
): Promise<InteractionState> {
  const currentUser = await getCurrentUserOrRedirect();
  const activityId = String(formData.get("activityId"));
  const result = await changeActivityParticipation(currentUser.id, activityId, "join");
  if (result.status === "success") await revalidatePlanSurfaces(activityId);
  return result;
}

export async function leaveActivityPostAction(
  _: InteractionState = initialInteractionState,
  formData: FormData,
): Promise<InteractionState> {
  const currentUser = await getCurrentUserOrRedirect();
  const activityId = String(formData.get("activityId"));
  const result = await changeActivityParticipation(currentUser.id, activityId, "leave");
  if (result.status === "success") await revalidatePlanSurfaces(activityId);
  return result;
}

export async function cancelActivityPostAction(
  _: InteractionState = initialInteractionState,
  formData: FormData,
): Promise<InteractionState> {
  const currentUser = await getCurrentUserOrRedirect();
  const postId = String(formData.get("postId"));
  const post = await getOwnedPost(postId, currentUser.id);

  if (!post?.activity_id || post.activities?.creator_id !== currentUser.id) {
    return {
      status: "error",
      message: "This post is not linked to a joinable plan.",
    };
  }

  const result = await managePlan(currentUser.id, post.activity_id, null);
  if (result.status === "success") await revalidatePlanSurfaces(post.activity_id);
  return result;
}

export async function deleteOwnPostAction(
  _: InteractionState = initialInteractionState,
  formData: FormData,
): Promise<InteractionState> {
  const currentUser = await getCurrentUserOrRedirect();
  const postId = String(formData.get("postId"));
  const post = await getOwnedPost(postId, currentUser.id);

  if (!post) return { status: "error", message: "This post is unavailable." };

  const image = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM public.posts WHERE id = ${post.id}::uuid FOR UPDATE`;
    const stored = await tx.posts.findFirst({ where: { id: post.id, author_id: currentUser.id }, select: { image_path: true } });
    if (!stored) return null;
    await tx.notifications.deleteMany({ where: { related_post_id: post.id } });
    await tx.posts.delete({ where: { id: post.id } });
    return stored.image_path;
  });
  if (post.post_type === "MOMENT_POST") {
    if (image) await (await import("@/server/social-media")).removeSocialPhoto("moments", post.id, image);
    await invalidateDiscoverMap();
  }

  refreshPostSurfaces();

  return {
    status: "success",
    message: "Post deleted.",
  };
}

export async function updateActivityPostAction(
  _: InteractionState = initialInteractionState,
  formData: FormData,
): Promise<InteractionState> {
  const currentUser = await getCurrentUserOrRedirect();
  const postId = String(formData.get("postId"));
  const title = String(formData.get("title") || "").trim();
  const content = String(formData.get("content") || "").trim();
  const locationText = String(formData.get("locationText") || "").trim();
  const startsAtValue = String(formData.get("startsAt") || "");
  const startsAt = startsAtValue ? new Date(startsAtValue) : null;
  const post = await getOwnedPost(postId, currentUser.id);

  if (!post?.activity_id || (post.post_type !== "ACTIVITY_POST" && post.post_type !== "INVITE_POST") || post.activities?.creator_id !== currentUser.id) {
    return {
      status: "error",
      message: "Only invite and activity posts can be edited here.",
    };
  }

  if (!title || !content || !startsAt || !Number.isFinite(startsAt.getTime())) {
    return {
      status: "error",
      message: "Title, description, and date/time are required.",
    };
  }

  if (title.length > 140 || content.length > 2000 || locationText.length > 255) {
    return { status: "error", message: "The plan details are too long." };
  }
  const receipt = String(formData.get("locationReceipt") || "");
  const location = receipt ? verifiedLocation(receipt, currentUser.id, "place") : null;
  if (receipt && location?.address !== locationText) return { status: "error", message: "Choose the location again, or enter it manually." };
  const result = await managePlan(currentUser.id, post.activity_id, {
    title, description: content, location_text: locationText || null, start_time: startsAt,
    ...(location && { city: location.city, country: location.country }),
  });
  if (result.status === "success") await revalidatePlanSurfaces(post.activity_id);
  return result;
}

export async function logoutAction() {
  await destroySession();
  await invalidateDiscoverMap();
  redirect("/");
}
