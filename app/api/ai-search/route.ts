import { NextResponse } from "next/server";
import { z } from "zod";
import { runAiSearch } from "@/lib/ai/services/ai-search";
import { AiUnavailable, withAiSearchRun } from "@/server/ai-usage";
import { getSessionUserId } from "@/lib/session";

const requestSchema = z.object({
  query: z.string().trim().min(6).max(500),
  requestId: z.uuid().optional(),
});

export async function POST(request: Request) {
  const userId = await getSessionUserId();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Describe what you want to discover in at least a few words." },
      { status: 400 },
    );
  }

  try {
    const input = parsed.data;
    const data = await withAiSearchRun(userId, input.requestId, () => runAiSearch(userId, input.query));
    return NextResponse.json(data, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const reasons = { quota: "You have used your AI searches for this month.", budget: "AI Search has reached its current usage budget.",
      rate: "Too many AI requests. Try again shortly.", duplicate: "This AI search was already submitted.", disabled: "AI Search is unavailable right now." };
    if (error instanceof AiUnavailable) return NextResponse.json({ error: reasons[error.reason] }, {
      status: error.reason === "disabled" ? 503 : error.reason === "duplicate" ? 409 : 429,
      headers: { "Cache-Control": "private, no-store" },
    });
    return NextResponse.json({ error: "AI Search is unavailable right now." }, { status: 500 });
  }
}
