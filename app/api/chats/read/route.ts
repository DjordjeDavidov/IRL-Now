import { NextRequest, NextResponse } from "next/server";
import { visibleCommunityWhere } from "@/server/content-access";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { markCommunityChatAsRead, markDirectThreadAsRead } from "@/server/direct-messages";

export async function POST(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const chatId = body?.chatId as string | undefined;
  const chatType = body?.chatType as "dm" | "community" | undefined;

  if (typeof chatId !== "string" || !/^[0-9a-f-]{36}$/i.test(chatId) || (chatType !== "dm" && chatType !== "community")) {
    return NextResponse.json({ error: "Chat id and chat type are required." }, { status: 400 });
  }

  try {
    if (chatType === "dm") {
      await markDirectThreadAsRead(userId, chatId);
    } else {
      const community = await prisma.communities.findUnique({
        where: { id: chatId, AND: [visibleCommunityWhere(userId)], community_members: { some: { user_id: userId } } },
        select: { id: true },
      });
      if (!community) return NextResponse.json({ error: "Chat unavailable." }, { status: 404 });
      await markCommunityChatAsRead(userId, chatId);
    }
  } catch {
    return NextResponse.json({ error: "Unable to update chat read state." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
