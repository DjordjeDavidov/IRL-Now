import "server-only";
import { currentUserSelect } from "@/lib/user-projections";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

export async function getCurrentUser() {
  const userId = await getSessionUserId();

  if (!userId) {
    return null;
  }

  return prisma.users.findUnique({
    where: { id: userId, status: "ACTIVE" },
    select: currentUserSelect,
  });
}

export async function getCurrentUserOrRedirect() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return {
    ...user,
    profile: user.profiles,
  };
}
