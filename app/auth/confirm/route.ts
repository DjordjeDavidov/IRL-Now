import { NextResponse, type NextRequest } from "next/server";
import { authConfig, RECOVERY_COOKIE } from "@/lib/auth/config";
import { endSupabaseSession, serverAuthClient, verifiedSupabaseUser } from "@/lib/auth/supabase-server";
import { resolveVerifiedIdentity } from "@/lib/auth/identity";

export async function GET(request: NextRequest) {
  const config = authConfig();
  const origin = config?.origin ?? request.nextUrl.origin;
  const go = (path: string) => NextResponse.redirect(new URL(path, origin), {
    headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  if (!config || !tokenHash || !/^[A-Za-z0-9_-]{24,256}$/.test(tokenHash)) {
    return go(type === "recovery" ? "/reset-password?notice=expired" : "/login?notice=expired");
  }
  if (type === "recovery") {
    const response = go("/reset-password");
    // Delay OTP verification until form submission so mail scanners cannot consume it.
    response.cookies.set(RECOVERY_COOKIE, tokenHash, {
      path: "/", httpOnly: true, sameSite: "lax", secure: origin.startsWith("https:"), maxAge: 900,
    });
    return response;
  }
  if (type !== "email") return go("/login?notice=expired");
  try {
    // Avoid replacing an already-authenticated browser with a different account from an email link.
    if (await verifiedSupabaseUser()) return go("/login?notice=signout-first");
    const client = await serverAuthClient();
    const result = await client?.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
    if (!result?.data.session || result.error) return go("/login?notice=expired");
    const verified = await verifiedSupabaseUser();
    const next = verified ? await resolveVerifiedIdentity(verified.user) : "/login?notice=unavailable";
    if (next === "/login?notice=unavailable") await endSupabaseSession();
    return go(next);
  } catch {
    await endSupabaseSession().catch(() => undefined);
    return go("/login?notice=expired");
  }
}
