import { authConfig } from "./config";

export const ADMIN_AUTH_COOKIE = "irl-admin-sb";
export const ADMIN_SESSION_COOKIE = "irl-admin-session";
export const adminCookiePath = "/admin";

export function isAdminProviderCookie(name: string) {
  return name === ADMIN_AUTH_COOKIE || name.startsWith(ADMIN_AUTH_COOKIE + ".");
}

export function adminAuthConfig() {
  return process.env.IRL_ADMIN_ENABLED === "true" ? authConfig() : null;
}

function seconds(key: string, fallback: number, low: number, high: number) {
  const value = Number(process.env[key]);
  return Number.isInteger(value) && value >= low && value <= high ? value : fallback;
}

export const adminLimits = {
  idle: seconds("IRL_ADMIN_IDLE_SECONDS", 900, 60, 3600),
  absolute: seconds("IRL_ADMIN_ABSOLUTE_SECONDS", 28_800, 300, 43_200),
  fresh: seconds("IRL_ADMIN_FRESH_MFA_SECONDS", 300, 30, 600),
  pending: 600,
  invite: seconds("IRL_ADMIN_INVITE_SECONDS", 86_400, 900, 604_800),
  factorLimit: 3,
  attempts: 6,
} as const;
