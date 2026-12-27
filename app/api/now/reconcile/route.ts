import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { reconcileNow } from "@/server/now-match";

export async function POST(request: Request) {
  const secret = process.env.IRL_NOW_RECONCILE_SECRET?.trim();
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  const cron = Boolean(secret && secret.length >= 32 && token && Buffer.byteLength(secret) === Buffer.byteLength(token) && timingSafeEqual(Buffer.from(secret), Buffer.from(token)));
  try {
    if (!cron && !(await getCurrentUser())?.profiles?.full_name) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    await reconcileNow();
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Matching is temporarily unavailable." }, { status: 503 });
  }
}
