import { NextResponse } from "next/server";
import { chatIdPattern } from "@/lib/chat";
import { getSessionUserId } from "@/lib/session";
import { markChatRead } from "@/server/chat-read";

export async function POST(request: Request) {
  const viewer = await getSessionUserId();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const { chatId, chatType, through } = body ?? {};
  if (typeof chatId !== "string" || !chatIdPattern.test(chatId) || typeof through !== "string" || !chatIdPattern.test(through) ||
      (chatType !== "dm" && chatType !== "community" && chatType !== "plan" && chatType !== "smart")) {
    return NextResponse.json({ error: "A chat and a displayed message are required." }, { status: 400 });
  }
  try {
    if (!await markChatRead(viewer, chatType, chatId, through)) return NextResponse.json({ error: "Chat unavailable." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Unable to update chat read state." }, { status: 503 });
  }
}
