import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { searchDirectMessageUsers } from "@/server/direct-messages";

export async function GET(request: Request) {
  const currentUserId = await getSessionUserId();

  if (!currentUserId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") ?? "";

  try {
    const users = await searchDirectMessageUsers(currentUserId, query);

    return NextResponse.json({ users });
  } catch {
    return NextResponse.json({ error: "Unable to search users." }, { status: 500 });
  }
}
