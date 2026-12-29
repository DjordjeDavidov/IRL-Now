import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { pruneBusinessAnalytics } from "@/server/business-analytics";
import { expireSandboxCampaigns } from "@/server/promotions";
import { reconcileSavedSearches } from "@/server/saved-searches";

export async function POST(request: Request) {
  const secret = process.env.IRL_MONETIZATION_JOB_SECRET;
  const raw = request.headers.get("authorization");
  const provided = Buffer.from(raw ?? "");
  const expected = Buffer.from("Bearer " + (secret ?? ""));
  if (!secret || secret.length < 32 || provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return NextResponse.json({ error: "Unavailable." }, { status: 401 });
  }
  const after = z.uuid().optional().safeParse(new URL(request.url).searchParams.get("after") ?? undefined);
  if (!after.success) return NextResponse.json({ error: "Invalid cursor." }, { status: 400 });
  try {
    const [searches, removed, expired] = await Promise.all([
      reconcileSavedSearches(new Date(), after.data), pruneBusinessAnalytics(), expireSandboxCampaigns(),
    ]);
    return NextResponse.json({ searches, removed, expired }, { headers: { "Cache-Control": "private, no-store" } });
  } catch { return NextResponse.json({ error: "Reconciliation is temporarily unavailable." }, { status: 503 }); }
}
