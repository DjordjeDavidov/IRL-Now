import { notFound } from "next/navigation";
import { ProfilePageView, profileTab } from "@/components/profile/profile-page-view";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { getProfilePageDataByUsername } from "@/server/queries";

export default async function PublicProfilePage({ params, searchParams }: {
  params: Promise<{ username: string }>; searchParams: Promise<{ tab?: string }>;
}) {
  const [viewer, { username }, { tab }] = await Promise.all([getCurrentUserOrRedirect(), params, searchParams]);
  const data = await getProfilePageDataByUsername(viewer.id, username);
  if (!data) notFound();
  return <ProfilePageView viewer={viewer} data={data} tab={profileTab(tab)} />;
}
