import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { z } from "zod";
import { ADMIN_AUTH_COOKIE, ADMIN_SESSION_COOKIE, adminAuthConfig, adminCookiePath, adminLimits, isAdminProviderCookie } from "@/lib/auth/admin-config";

function providerCookieOptions(secure: boolean) {
  return { name: ADMIN_AUTH_COOKIE, path: adminCookiePath, httpOnly: true, secure, sameSite: "strict" as const };
}

export async function adminProviderClient() {
  const config = adminAuthConfig();
  if (!config) return null;
  const store = await cookies();
  const shadow = new Map(store.getAll().filter(({ name }) => isAdminProviderCookie(name)).map(({ name, value }) => [name, value]));
  const options = providerCookieOptions(config.origin.startsWith("https:"));
  return createServerClient(config.url, config.key, {
    cookieOptions: options,
    cookies: {
      getAll: () => [...shadow].map(([name, value]) => ({ name, value })),
      setAll: (changes) => {
        for (const { name, value, options: update } of changes) {
          if (!isAdminProviderCookie(name)) continue;
          if (update.maxAge === 0) shadow.delete(name);
          else shadow.set(name, value);
          try { store.set(name, value, { ...update, ...options }); }
          catch { /* The proxy persists refreshes before rendering a Server Component. */ }
        }
      },
    },
  });
}

export type AdminProvider = NonNullable<Awaited<ReturnType<typeof adminProviderClient>>>;

const claimsSchema = z.object({ sub: z.uuid(), session_id: z.uuid(), aal: z.enum(["aal1", "aal2"]), exp: z.number().int() });

export async function readStaffIdentity(client: AdminProvider, now = new Date()) {
  const { data, error } = await client.auth.getUser();
  if (error || !data.user?.email_confirmed_at || data.user.is_anonymous) return null;
  const token = await client.auth.getClaims();
  const claims = claimsSchema.safeParse(token.data?.claims);
  if (token.error || !claims.success || claims.data.sub !== data.user.id || claims.data.exp * 1000 <= now.getTime()) return null;
  const factors = (data.user.factors ?? []).filter((factor) => factor.factor_type === "totp");
  return { userId: claims.data.sub, providerSession: claims.data.session_id, aal: claims.data.aal,
    factors: factors.map(({ id, status, friendly_name }) => ({ id, status, name: friendly_name ?? "Authenticator" })) };
}

export async function setStaffSessionCookie(token: string) {
  const config = adminAuthConfig();
  if (!config) throw new Error("Admin authentication unavailable");
  (await cookies()).set(ADMIN_SESSION_COOKIE, token, {
    path: adminCookiePath, httpOnly: true, sameSite: "strict", secure: config.origin.startsWith("https:"), maxAge: adminLimits.absolute,
  });
}

export async function clearStaffCookies(client: AdminProvider | null) {
  try { await client?.auth.signOut({ scope: "local" }); }
  catch { /* Local access is separately revoked. */ }
  const store = await cookies();
  const secure = adminAuthConfig()?.origin.startsWith("https:") ?? true;
  for (const { name } of store.getAll()) {
    if (name === ADMIN_SESSION_COOKIE || isAdminProviderCookie(name)) {
      store.set(name, "", { path: adminCookiePath, secure, sameSite: "strict", httpOnly: true, maxAge: 0 });
    }
  }
}
