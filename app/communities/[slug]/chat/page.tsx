import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { communityChatWhere } from "@/server/chat-access";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export default async function CommunityChatRedirectPage({ params }: PageProps) {
  const [{ slug }, viewer] = await Promise.all([params, getCurrentUserOrRedirect()]);

  if (!slug) {
    notFound();
  }

  const community = await prisma.communities.findFirst({
    where: { slug, AND: [communityChatWhere(viewer.id)] },
    select: {
      id: true,
    },
  });

  if (!community) {
    notFound();
  }

  redirect(`/chats/${community.id}`);
}
