import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { searchFriendTags } from "@/server/friend-tags";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const viewer = await getSessionUserId();
  if (!viewer) return NextResponse.json({ error: "Sign in to tag friends." }, { status: 401, headers });
  try {
    const query = new URL(request.url).searchParams.get("q")?.trim().replace(/^@/, "") ?? "";
    return NextResponse.json({ people: await searchFriendTags(viewer, query) }, { headers });
  } catch {
    return NextResponse.json({ error: "Friend search is unavailable." }, { status: 503, headers });
  }
}
