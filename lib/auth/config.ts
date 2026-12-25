export type SocialProvider = "google" | "apple";

export function isSupabaseAuthEnabled() {
  return process.env.IRL_AUTH_MODE === "supabase";
}

function trustedOrigin(value: string | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((url.protocol === "https:" || (url.protocol === "http:" && loopback)) &&
        !url.username && !url.password && !url.search && !url.hash && url.pathname === "/") return url.origin;
  } catch { /* Invalid configuration is treated as unavailable. */ }
  return null;
}

export function authConfig() {
  if (!isSupabaseAuthEnabled()) return null;
  const url = trustedOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const origin = trustedOrigin(process.env.IRL_AUTH_SITE_URL);
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && origin && key ? { url, key, origin } : null;
}

export function providerEnabled(provider: SocialProvider) {
  return Boolean(authConfig()) && (provider === "google" ? process.env.IRL_AUTH_GOOGLE : process.env.IRL_AUTH_APPLE) === "true";
}

export function legalUrl(value: string | undefined) {
  try {
    if (!value) return null;
    if (/^\/(?![\/\\])[^\\\s]*$/.test(value)) return value;
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export const AUTH_COOKIE = "irl-sb-auth";
export const RECOVERY_COOKIE = "irl-sb-recovery";

export function isAuthCookie(name: string) {
  return name === AUTH_COOKIE || name.startsWith(`${AUTH_COOKIE}.`);
}
