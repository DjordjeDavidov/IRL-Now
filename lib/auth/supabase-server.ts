import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { AUTH_COOKIE, authConfig, isAuthCookie, RECOVERY_COOKIE } from "./config";

export async function serverAuthClient() {
  const config = authConfig();
  if (!config) return null;
  const store = await cookies();
  return createServerClient(config.url, config.key, {
    cookieOptions: { name: AUTH_COOKIE, path: "/", httpOnly: true, sameSite: "lax", secure: config.origin.startsWith("https:") },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (changes) => {
        try { for (const { name, value, options } of changes) store.set(name, value, options); }
        catch { /* Server Components rely on the proxy for cookie refresh. */ }
      },
    },
  });
}

// The recovery flow keeps its provider session in memory and never grants an app session.
export function recoveryAuthClient() {
  const config = authConfig();
  return config ? createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }) : null;
}

export async function verifiedSupabaseUser() {
  const store = await cookies();
  if (!store.getAll().some(({ name }) => isAuthCookie(name))) return null;
  const client = await serverAuthClient();
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getUser();
    return !error && data.user?.email && data.user.email_confirmed_at ? { client, user: data.user } : null;
  } catch { return null; }
}

export async function endSupabaseSession() {
  try { await (await serverAuthClient())?.auth.signOut({ scope: "local" }); }
  finally {
    const store = await cookies();
    for (const { name } of store.getAll()) {
      if (isAuthCookie(name) || name.startsWith(`${AUTH_COOKIE}-`) || name === RECOVERY_COOKIE) store.delete(name);
    }
  }
}
