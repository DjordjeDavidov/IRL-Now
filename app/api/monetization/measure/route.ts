import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUserId } from "@/lib/session";
import { recordBusinessAnalytics } from "@/server/business-analytics";
import { beginPromotionViewport, billSandboxImpression, recordPromotionClick, reportPromotion } from "@/server/promotions";

const ticket = z.string().min(1).max(600);
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("analytics"), events: z.array(z.object({
    ticket, kind: z.enum(["impression", "view", "details", "directions", "booking", "engagement", "active"]),
  })).min(1).max(12) }),
  z.object({ action: z.enum(["begin", "qualify", "hide", "report", "promo-click"]), ticket }),
]);

function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin !== new URL(request.url).origin && origin !== process.env.IRL_AUTH_SITE_URL) return reply({ ok: false }, 403);
  const viewer = await getSessionUserId();
  if (!viewer) return reply({ ok: false }, 401);
  const payload = input.safeParse(await request.json().catch(() => null));
  if (!payload.success) return reply({ ok: false }, 400);
  try {
    const data = payload.data;
    if (data.action === "analytics") {
      await recordBusinessAnalytics(viewer, data.events);
      return reply({ ok: true });
    }
    if (data.action === "begin") {
      const challenge = await beginPromotionViewport(viewer, data.ticket);
      return reply({ ok: Boolean(challenge), challenge });
    }
    if (data.action === "qualify") return reply({ ok: await billSandboxImpression(viewer, data.ticket) });
    if (data.action === "promo-click") return reply({ ok: await recordPromotionClick(viewer, data.ticket) });
    return reply({ ok: await reportPromotion(viewer, data.ticket, data.action === "report") });
  } catch { return reply({ error: "Measurement is temporarily unavailable." }, 503); }
}
