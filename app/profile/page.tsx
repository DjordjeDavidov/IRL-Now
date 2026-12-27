import { redirect } from "next/navigation";
import { ProfilePageView, profileTab } from "@/components/profile/profile-page-view";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { signedInDestination } from "@/server/onboarding";
import { getProfilePageData } from "@/server/queries";

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [viewer, { tab }] = await Promise.all([getCurrentUserOrRedirect(), searchParams]);
  if (!viewer.profile?.full_name) redirect(await signedInDestination(viewer.id, null));
  const data = await getProfilePageData(viewer.id);
  if (!data) redirect("/home");
  return <ProfilePageView viewer={viewer} data={data} tab={profileTab(tab)} />;
}
