import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { searchBusinessInviteCandidates } from "@/server/business-access";
import { activityIdPattern } from "@/server/plan-queries";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  try {
    const viewerId = await getSessionUserId();
    if (!viewerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
    const { searchParams } = new URL(request.url);
    const businessId = searchParams.get("businessId") ?? "";
    if (!activityIdPattern.test(businessId)) return NextResponse.json({ error: "Invalid business." }, { status: 400, headers });
    const people = await searchBusinessInviteCandidates(viewerId, businessId, searchParams.get("q") ?? "");
    return NextResponse.json({ people }, { headers });
  } catch {
    return NextResponse.json({ error: "Team search is unavailable." }, { status: 503, headers });
  }
}
