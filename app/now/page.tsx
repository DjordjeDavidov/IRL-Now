import { redirect } from "next/navigation";
import { NowWorkspace } from "@/components/now/now-workspace";
import { PlanShell } from "@/components/plans/plan-shell";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { loadNowPage } from "@/server/now-view";
import { signedInDestination } from "@/server/onboarding";

export const metadata = { title: "IRL Now Mode | IRL Now" };

export default async function NowPage() {
  const viewer = await getCurrentUserOrRedirect();
  if (!viewer.profile?.full_name) redirect(await signedInDestination(viewer.id, null));
  const data = await loadNowPage(viewer.id, viewer.profile.city);
  return <PlanShell viewer={viewer}><NowWorkspace data={data} profileCity={viewer.profile.city} weather={process.env.IRL_NOW_WEATHER === "open-meteo"} /></PlanShell>;
}
