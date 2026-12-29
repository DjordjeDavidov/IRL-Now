"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { experienceDate, momentAudience, momentCaptionMax, type MomentAudience } from "@/lib/social-feed";
import type { FormState } from "@/lib/validation";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { visiblePostWhere } from "@/server/content-access";
import { findCreateCommunity } from "@/server/create-queries";
import { invalidateDiscoverMap } from "@/server/discover-map-invalidation";
import { readFriendTags, saveFriendTags } from "@/server/friend-tags";
import { confirmedMomentVenue, linkableMomentPlan, publicMomentWhere } from "@/server/moments";
import { activityIdPattern } from "@/server/plan-queries";
import { cleanSocialPhoto, removeSocialPhoto, uploadSocialPhoto } from "@/server/social-media";
import { hasSocialFeed } from "@/server/social-schema";

const unavailable = "This Moment is unavailable.";

export async function saveMomentAction(editId: string | null, _: FormState, form: FormData): Promise<FormState> {
  const viewer = await getCurrentUserOrRedirect();
  if (!viewer.profile?.full_name || !await hasSocialFeed()) return { message: "Moment publishing is unavailable." };
  if (editId && !activityIdPattern.test(editId)) return { message: unavailable };
  const text = (key: string) => {
    const value = form.get(key);
    return typeof value === "string" ? value.trim() : "";
  };
  const id = editId ?? randomUUID();
  const content = text("content");
  const location = text("location");
  const audience = text("audience") as MomentAudience;
  const day = experienceDate(text("day"));
  const activityId = text("activity");
  const categoryId = text("category");
  const communityId = text("community");
  const share = form.get("shareOnMap") === "yes";
  const tags = readFriendTags(form.getAll("friend_tags"));
  if (content.length > momentCaptionMax || location.length > 255 || !momentAudience.includes(audience) || day === undefined ||
    !tags || [activityId, communityId, categoryId].some((value) => value && !activityIdPattern.test(value))) {
    return { message: "Check the caption, audience, date, and selected details." };
  }
  const candidate = form.get("image");
  const image = candidate instanceof File && candidate.size ? candidate : null;
  if (!editId && !image) return { message: "Add a photo to share a Moment." };
  let uploaded: string | null = null;
  let previous: string | null = null;
  try {
    if (communityId && !await findCreateCommunity(viewer.id, { id: communityId })) return { message: "This community is unavailable." };
    const plan = activityId && await prisma.activities.findFirst({ where: { AND: [linkableMomentPlan(viewer.id), { id: activityId }] },
      select: { invite_visibility: true, community_id: true, communities: { select: { visibility: true } }, category_id: true } });
    if (activityId && (!plan || (communityId && plan.community_id !== communityId) ||
      (audience === "PUBLIC" && (plan.invite_visibility !== "PUBLIC" || plan.communities?.visibility === "PRIVATE")))) {
      return { message: "Choose a plan available to this audience." };
    }
    if (categoryId && !await prisma.activity_categories.findUnique({ where: { id: categoryId }, select: { id: true } })) {
      return { message: "Choose an available category." };
    }
    const old = editId && await prisma.posts.findFirst({ where: visiblePostWhere(viewer.id, { id, author_id: viewer.id, post_type: "MOMENT_POST" }),
      select: { image_path: true, location_text: true, community_id: true,
        moment_venue: { select: { name: true, latitude: true, longitude: true, city: true, provider_id: true, credit: true } } } });
    if (editId && (!old || old.community_id !== (communityId || null))) return { message: unavailable };
    const receipt = form.get("locationReceipt");
    const business = text("businessVenue");
    const venue = share && (receipt || business ? await confirmedMomentVenue(viewer.id, location, receipt, business)
      : old && old.location_text === location ? old.moment_venue : null);
    if (share && (!venue || audience !== "PUBLIC" || viewer.profile.profile_visibility !== "PUBLIC")) {
      return { message: "Map sharing requires a public profile, a public audience and a confirmed public venue." };
    }
    if (image) {
      const bytes = await cleanSocialPhoto(image);
      if (!bytes) return { message: "Choose an undamaged JPG, PNG, or WebP photo up to 8 MB." };
      uploaded = await uploadSocialPhoto("moments", id, bytes);
      if (!uploaded) return { message: "The photo could not upload. Your draft is still here. Try again." };
    }
    await prisma.$transaction(async (tx) => {
      const data = { content, location_text: location || null, starts_at: day, activity_id: activityId || null,
        invite_visibility: audience, ...(uploaded && { image_path: uploaded, image_url: `/api/posts/${id}/image` }) };
      if (editId) {
        await tx.$queryRaw`SELECT id FROM public.posts WHERE id = ${id}::uuid FOR UPDATE`;
        const stored = await tx.posts.findFirstOrThrow({ where: visiblePostWhere(viewer.id, { id, author_id: viewer.id, post_type: "MOMENT_POST" }),
          select: { image_path: true } });
        previous = stored.image_path;
        await tx.posts.update({ where: { id }, data: { ...data, updated_at: new Date() } });
      } else {
        await tx.posts.create({ data: { ...data, id, author_id: viewer.id, post_type: "MOMENT_POST", community_id: communityId || null } });
      }
      if (venue) {
        if (!await tx.posts.findFirst({ where: { AND: [publicMomentWhere(viewer.id), { id }] }, select: { id: true } })) {
          throw new Error("Moment audience unavailable for map sharing");
        }
        const pin = { ...venue, category_id: categoryId || (plan && plan.category_id) || null };
        await tx.moment_venues.upsert({ where: { post_id: id }, create: { ...pin, post_id: id }, update: pin });
      } else if (editId) await tx.moment_venues.deleteMany({ where: { post_id: id } });
      if (!editId || form.has("editTags")) await saveFriendTags(tx, viewer.id, id, tags);
    });
  } catch {
    const stored = uploaded ? await prisma.posts.findUnique({ where: { id }, select: { image_path: true } }).catch(() => undefined) : undefined;
    if (uploaded && stored !== undefined && stored?.image_path !== uploaded) await removeSocialPhoto("moments", id, uploaded);
    return { message: "Could not save the Moment. Check the selected details and try again." };
  }
  if (uploaded && previous) await removeSocialPhoto("moments", id, previous);
  await invalidateDiscoverMap();
  revalidatePath("/home");
  revalidatePath("/moments");
  revalidatePath("/activity");
  revalidatePath("/communities/[slug]", "page");
  revalidatePath("/profile/[username]", "page");
  revalidatePath(`/posts/${id}`);
  redirect(`/posts/${id}`);
}

export async function removeOwnTag(form: FormData) {
  const viewer = await getCurrentUserOrRedirect();
  const id = String(form.get("postId") ?? "");
  if (!activityIdPattern.test(id) || !await hasSocialFeed()) return;
  await prisma.$transaction(async (tx) => {
    await tx.post_friend_tags.updateMany({ where: { post_id: id, user_id: viewer.id, removed_at: null }, data: { removed_at: new Date() } });
    await tx.notifications.deleteMany({ where: { related_post_id: id, user_id: viewer.id, type: "POST_TAGGED" } });
  });
  revalidatePath("/activity");
  revalidatePath(`/posts/${id}`);
}

export async function reportSocialPost(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await getCurrentUserOrRedirect();
  const id = String(form.get("postId") ?? "");
  const reason = String(form.get("reason") ?? "").trim();
  if (!activityIdPattern.test(id) || reason.length < 4 || reason.length > 500) return { message: "Describe the issue in 4–500 characters." };
  try {
    const post = await prisma.posts.findFirst({ where: visiblePostWhere(viewer.id, { id, author_id: { not: viewer.id } }), select: { id: true } });
    if (!post) return { message: "This post is unavailable." };
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`social-report:${viewer.id}:${id}`}))`;
      if (await tx.reports.count({ where: { reporter_id: viewer.id, target_post_id: id } })) return;
      await tx.reports.create({ data: { reporter_id: viewer.id, target_type: "POST", target_post_id: id, reason } });
    });
    await invalidateDiscoverMap();
    return { message: "Report sent for review.", success: true };
  } catch {
    return { message: "Could not send the report. Try again." };
  }
}
