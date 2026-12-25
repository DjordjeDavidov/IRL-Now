import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, authConfig, isAuthCookie } from "@/lib/auth/config";

export async function proxy(request: NextRequest) {
  const config = authConfig();
  if (!config || !request.cookies.getAll().some(({ name }) => isAuthCookie(name))) return NextResponse.next();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.key, {
    cookieOptions: { name: AUTH_COOKIE, path: "/", httpOnly: true, sameSite: "lax", secure: config.origin.startsWith("https:") },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (changes, headers) => {
        for (const { name, value } of changes) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of changes) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers ?? {})) response.headers.set(name, value);
        response.headers.set("Cache-Control", "private, no-store");
      },
    },
  });
  try { await supabase.auth.getClaims(); } catch { /* Protected handlers still verify identity and fail closed. */ }
  return response;
}

export const config = {
  matcher: ["/((?!_next/|brand/|landing/|auth/callback|auth/confirm|favicon|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2)$).*)"],
};
