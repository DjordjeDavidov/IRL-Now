import { notFound, redirect } from "next/navigation";
import { CreateWorkspace } from "@/components/create/create-workspace";
import { PlanShell } from "@/components/plans/plan-shell";
import { createBack, readCreateType } from "@/lib/create-content";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { signedInDestination } from "@/server/onboarding";
import { findCreateCommunity, getLinkablePlans } from "@/server/create-queries";
import { getPlanOptions } from "@/server/plan-queries";
import { planLocalTime } from "@/lib/plans";
import { findPublicBusinessEvent, findPublicBusinessVenue } from "@/server/business";
import { hasNowMode, interestCatalog } from "@/server/now-interests";
import { activityIdPattern } from "@/server/plan-queries";
import { hasPublicPlanLocations } from "@/server/activity-map-config";
import { momentPlans } from "@/server/moments";
import { hasSocialFeed } from "@/server/social-schema";

export const metadata = { title: "Create | IRL Now" };

export default async function CreatePage({ searchParams }: {
  searchParams: Promise<{ type?: string; from?: string; community?: string; businessEvent?: string; businessVenue?: string; plan?: string; momentVenue?: string }>;
}) {
  const [viewer, params] = await Promise.all([getCurrentUserOrRedirect(), searchParams]);
  if (!viewer.profile?.full_name) redirect(await signedInDestination(viewer.id, null));
  if (params.community && (typeof params.community !== "string" || params.community.length > 140)) notFound();

  const community = params.community ? await findCreateCommunity(viewer.id, { slug: params.community }) : null;
  if (params.community && !community) notFound();

  if (params.businessEvent && params.businessVenue) notFound();
  const [options, plans, pinAvailable, event, businessVenue, interestOptions, social] = await Promise.all([
    getPlanOptions(viewer.id),
    getLinkablePlans(viewer.id, community?.id ?? null),
    hasPublicPlanLocations(),
    typeof params.businessEvent === "string" && activityIdPattern.test(params.businessEvent)
      ? findPublicBusinessEvent(params.businessEvent, viewer.id) : null,
    typeof params.businessVenue === "string" && activityIdPattern.test(params.businessVenue)
      ? findPublicBusinessVenue(params.businessVenue, viewer.id) : null,
    hasNowMode().then((ready) => ready ? interestCatalog() : undefined),
    hasSocialFeed(),
  ]);
  if ((params.businessEvent && (!event || event.start_time <= new Date())) || (params.businessVenue && !businessVenue)) notFound();
  const venue = event?.business ?? businessVenue;
  const linkedBusiness = event ? { kind: "event" as const, id: event.id, title: event.title }
    : businessVenue ? { kind: "venue" as const, id: businessVenue.id, title: businessVenue.name } : undefined;
  const privatePhotos = Boolean(process.env.IRL_PRIVATE_POST_MEDIA_BUCKET?.trim());
  const [related, place] = social ? await Promise.all([
    momentPlans(viewer.id, community?.id, params.plan),
    params.momentVenue && activityIdPattern.test(params.momentVenue) ? findPublicBusinessVenue(params.momentVenue, viewer.id) : null,
  ]) : [[], null];

  return <PlanShell viewer={viewer}>
    <CreateWorkspace initialType={linkedBusiness ? "plan" : readCreateType(params.type)} back={createBack(params.from, community)}
      author={{ name: viewer.profile.full_name, avatarUrl: viewer.profile.avatar_url, profilePrivate: viewer.profile.profile_visibility === "PRIVATE" }} community={community} plans={plans}
      privatePhotos={privatePhotos} moment={social ? { plans: related, categories: options.categories, community, privatePhotos,
        profilePrivate: viewer.profile.profile_visibility === "PRIVATE", preselectedPlan: params.plan,
        ...(place && { business: { id: place.id, address: place.address } }),
      } : undefined}
      planProps={{ ...options, pinAvailable, linkedBusiness, interestOptions, initial: {
        title: "", categoryId: event?.category.id ?? "", description: "", day: "", time: "", venue: venue?.address ?? "",
        ...(event && planLocalTime(event.start_time)),
        city: venue?.city ?? viewer.profile.city ?? "", country: venue?.country ?? viewer.profile.country ?? "", capacity: "8",
        audience: community?.visibility === "PRIVATE" ? "community" : "public", communityId: community?.id ?? "",
        publicPin: "",
      } }} />
  </PlanShell>;
}
