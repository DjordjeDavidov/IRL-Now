import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/session";
import { suggestLocations } from "@/server/location-service";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ suggestions: [] }, { status: 401, headers });
  const body = await request.json().catch(() => null);
  const mode = body?.mode;
  const query = typeof body?.query === "string" ? body.query.trim().normalize("NFC") : "";
  const city = typeof body?.city === "string" ? body.city.trim().slice(0, 100) : "";
  const countryCode = typeof body?.countryCode === "string" && /^[a-z]{2}$/i.test(body.countryCode) ? body.countryCode.toLowerCase() : undefined;
  if ((mode !== "city" && mode !== "place") || query.length < 3 || query.length > 160 || /[\u0000-\u001f\u007f]/.test(query)) {
    return NextResponse.json({ suggestions: [] }, { status: 400, headers });
  }
  const exact = body.exact === true;
  if (exact && (mode !== "place" || query.length < 6)) return NextResponse.json({ suggestions: [] }, { status: 400, headers });
  const result = await suggestLocations(userId, { mode, query, city, countryCode, exact }, request.signal);
  return NextResponse.json(result, { headers });
}
