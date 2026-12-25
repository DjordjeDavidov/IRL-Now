import { NextResponse, type NextRequest } from "next/server";
import { authConfig } from "@/lib/auth/config";
import { endSupabaseSession, serverAuthClient, verifiedSupabaseUser } from "@/lib/auth/supabase-server";
import { resolveVerifiedIdentity } from "@/lib/auth/identity";

export async function GET(request: NextRequest) {
  const config = authConfig();
  const url = request.nextUrl;
  const origin = config?.origin ?? url.origin;
  const returnTo = url.searchParams.get("from") === "register" ? "/register" : "/login";
  const go = (path: string) => NextResponse.redirect(new URL(path, origin), {
    headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
  if (url.searchParams.get("error") || url.searchParams.get("error_code")) {
    const cancelled = [url.searchParams.get("error"), url.searchParams.get("error_code")].includes("access_denied");
    return go(`${returnTo}?notice=${cancelled ? "cancelled" : "oauth"}`);
  }
  const code = url.searchParams.get("code");
  if (!config || !code || code.length > 1024) return go(`${returnTo}?notice=oauth`);
  try {
    const client = await serverAuthClient();
    const exchanged = await client?.auth.exchangeCodeForSession(code);
    if (!exchanged?.data.session || exchanged.error) return go(`${returnTo}?notice=oauth`);
    const verified = await verifiedSupabaseUser();
    const next = verified ? await resolveVerifiedIdentity(verified.user) : "/login?notice=unavailable";
    if (next === "/login?notice=unavailable") await endSupabaseSession();
    return go(next);
  } catch {
    await endSupabaseSession().catch(() => undefined);
    return go(`${returnTo}?notice=oauth`);
  }
}
