import { notFound, redirect } from "next/navigation";
import { CreateWorkspace } from "@/components/create/create-workspace";
import { PlanShell } from "@/components/plans/plan-shell";
import { createBack, readCreateType } from "@/lib/create-content";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { findCreateCommunity, getLinkablePlans } from "@/server/create-queries";
import { getPlanOptions } from "@/server/plan-queries";
import { hasPublicPlanLocations } from "@/server/activity-map-config";

export const metadata = { title: "Create | IRL Now" };

export default async function CreatePage({ searchParams }: {
  searchParams: Promise<{ type?: string; from?: string; community?: string }>;
}) {
  const [viewer, params] = await Promise.all([getCurrentUserOrRedirect(), searchParams]);
  if (!viewer.profile?.full_name) redirect("/onboarding");
  if (params.community && (typeof params.community !== "string" || params.community.length > 140)) notFound();

  const community = params.community ? await findCreateCommunity(viewer.id, { slug: params.community }) : null;
  if (params.community && !community) notFound();

  const [options, plans, pinAvailable] = await Promise.all([
    getPlanOptions(viewer.id),
    getLinkablePlans(viewer.id, community?.id ?? null),
    hasPublicPlanLocations(),
  ]);

  return <PlanShell viewer={viewer}>
    <CreateWorkspace initialType={readCreateType(params.type)} back={createBack(params.from, community)}
      author={{ name: viewer.profile.full_name, avatarUrl: viewer.profile.avatar_url, profilePrivate: viewer.profile.profile_visibility === "PRIVATE" }} community={community} plans={plans}
      privatePhotos={Boolean(process.env.IRL_PRIVATE_POST_MEDIA_BUCKET?.trim())}
      planProps={{ ...options, pinAvailable, initial: {
        title: "", categoryId: "", description: "", day: "", time: "", venue: "",
        city: viewer.profile.city ?? "", country: viewer.profile.country ?? "", capacity: "8",
        audience: community?.visibility === "PRIVATE" ? "community" : "public", communityId: community?.id ?? "",
        publicPin: "",
      } }} />
  </PlanShell>;
}
