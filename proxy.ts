import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, authConfig, isAuthCookie } from "@/lib/auth/config";
import { ADMIN_AUTH_COOKIE, adminAuthConfig, adminCookiePath, isAdminProviderCookie } from "@/lib/auth/admin-config";

export async function proxy(request: NextRequest) {
  const admin = request.nextUrl.pathname === "/admin" || request.nextUrl.pathname.startsWith("/admin/");
  const config = admin ? adminAuthConfig() : authConfig();
  const recognized = admin ? isAdminProviderCookie : isAuthCookie;
  const path = admin ? adminCookiePath : "/";
  const cookieOptions = { name: admin ? ADMIN_AUTH_COOKIE : AUTH_COOKIE, path, httpOnly: true,
    sameSite: (admin ? "strict" : "lax") as "strict" | "lax", secure: config?.origin.startsWith("https:") ?? true };
  let response = NextResponse.next({ request });
  if (admin) response.headers.set("Cache-Control", "private, no-store");
  if (!config || !request.cookies.getAll().some(({ name }) => recognized(name))) return response;
  const supabase = createServerClient(config.url, config.key, {
    cookieOptions,
    cookies: {
      getAll: () => admin ? request.cookies.getAll().filter(({ name }) => recognized(name)) : request.cookies.getAll(),
      setAll: (changes, headers) => {
        const permitted = admin ? changes.filter(({ name }) => recognized(name)) : changes;
        for (const { name, value } of permitted) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of permitted) {
          response.cookies.set(name, value, admin ? { ...options, ...cookieOptions } : options);
        }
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
