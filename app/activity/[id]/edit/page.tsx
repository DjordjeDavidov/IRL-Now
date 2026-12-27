import { notFound, redirect } from "next/navigation";
import { editPlanAction } from "@/actions/plans";
import { EditPlanWorkspace } from "@/components/create/create-workspace";
import { PlanShell } from "@/components/plans/plan-shell";
import { planLocalTime, planState, planVisibilityLabel } from "@/lib/plans";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { getPlan, getPlanOptions } from "@/server/plan-queries";
import { hasPublicPlanLocations } from "@/server/activity-map-config";
import { prisma } from "@/lib/prisma";
import { hasNowMode, interestCatalog } from "@/server/now-interests";

export const metadata = { title: "Edit plan | IRL Now" };

export default async function EditPlanPage({ params }: { params: Promise<{ id: string }> }) {
  const [viewer, { id }] = await Promise.all([getCurrentUserOrRedirect(), params]);
  const activity = await getPlan(viewer.id, id, true);
  if (!activity) notFound();
  const back = `/activity/${id}`;
  const count = activity._count.activity_participants;
  const state = planState(activity.status, activity.start_time, count, activity.max_participants, new Date());
  if (state === "cancelled" || state === "ended") redirect(back);

  const [options, pinAvailable, ready] = await Promise.all([getPlanOptions(viewer.id), hasPublicPlanLocations(), hasNowMode()]);
  const [interestOptions, interests] = ready ? await Promise.all([
    interestCatalog(), prisma.now_plan_interests.findMany({ where: { activity_id: id }, select: { interest_id: true } }),
  ]) : [undefined, []];
  const community = activity.communities?.visibility === "PRIVATE";
  const pin = pinAvailable && activity.invite_visibility === "PUBLIC" && !community
    ? await prisma.activity_public_locations.findUnique({ where: { activity_id: id }, select: { longitude: true, latitude: true } })
    : null;

  return (
    <PlanShell viewer={viewer}>
      <EditPlanWorkspace action={editPlanAction.bind(null, id)} back={back} pinAvailable={pinAvailable} {...options}
        interestOptions={interestOptions} initialInterests={interests.map((row) => row.interest_id)}
        edit={{
          imageUrl: activity.image_url, count, visibility: planVisibilityLabel(activity.invite_visibility, activity.communities),
          canUpload: activity.invite_visibility === "PUBLIC" && !community,
        }}
        initial={{
          ...planLocalTime(activity.start_time),
          title: activity.title, description: activity.description ?? "", categoryId: activity.activity_categories?.id ?? "",
          city: activity.city ?? "", country: activity.country ?? "", venue: activity.location_text ?? "",
          capacity: activity.max_participants?.toString() ?? "",
          audience: community ? "community" : activity.invite_visibility === "FOLLOWERS_FRIENDS" ? "followers" : "public",
          communityId: community ? activity.communities?.id ?? "" : "",
          publicPin: pin ? `${pin.longitude},${pin.latitude}` : "",
        }}
      />
    </PlanShell>
  );
}
