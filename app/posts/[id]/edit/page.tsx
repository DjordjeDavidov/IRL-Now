import { notFound } from "next/navigation";
import { EditMomentWorkspace } from "@/components/create/create-workspace";
import { PlanShell } from "@/components/plans/plan-shell";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { visibleFriendTags } from "@/server/friend-tags";
import { editableMoment, momentPlans } from "@/server/moments";
import { getPlanOptions } from "@/server/plan-queries";

export const metadata = { title: "Edit Moment | IRL Now" };

export default async function EditMomentPage({ params }: { params: Promise<{ id: string }> }) {
  const [viewer, { id }] = await Promise.all([getCurrentUserOrRedirect(), params]);
  const moment = await editableMoment(viewer.id, id);
  if (!moment || !viewer.profile?.full_name) notFound();
  const [plans, { categories }, tags] = await Promise.all([
    momentPlans(viewer.id, moment.communities?.id, moment.activity_id ?? undefined),
    getPlanOptions(viewer.id),
    visibleFriendTags(viewer.id, [id]),
  ]);
  return <PlanShell viewer={viewer}><EditMomentWorkspace options={{ plans, categories, community: moment.communities,
    profilePrivate: viewer.profile.profile_visibility === "PRIVATE", privatePhotos: Boolean(process.env.IRL_PRIVATE_POST_MEDIA_BUCKET?.trim()),
  }} initial={{ id, caption: moment.content, venue: moment.location_text ?? "", audience: moment.invite_visibility,
    image: moment.image_url, date: moment.starts_at?.toISOString().slice(0, 10) ?? "", plan: moment.activity_id ?? "",
    shared: Boolean(moment.moment_venue), category: moment.moment_venue?.category_id ?? "", tags: tags.get(id) ?? [],
  }} /></PlanShell>;
}
