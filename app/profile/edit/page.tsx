import { redirect } from "next/navigation";
import { signedInDestination } from "@/server/onboarding";
import { toEditProfileUser } from "@/lib/user-projections";
import { editProfileAction } from "@/actions/profile";
import { PlanShell } from "@/components/plans/plan-shell";
import { EditProfileForm } from "@/components/profile/edit-profile-form";
import { prisma } from "@/lib/prisma";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { favoriteInterests, hasNowMode, interestCatalog } from "@/server/now-interests";

export default async function EditProfilePage() {
  const viewer = await getCurrentUserOrRedirect();
  if (!viewer.profile?.full_name) redirect(await signedInDestination(viewer.id, null));
  const [interests, chosen, favorites] = await Promise.all([
    interestCatalog(),
    prisma.user_interests.findMany({ where: { user_id: viewer.id }, select: { interest_id: true } }),
    hasNowMode().then((ready) => ready ? favoriteInterests(viewer.id) : undefined),
  ]);
  return <PlanShell viewer={viewer}>
    <EditProfileForm action={editProfileAction} user={toEditProfileUser(viewer)}
      interests={interests} selected={chosen.map(({ interest_id }) => interest_id)} favorites={favorites} />
  </PlanShell>;
}
