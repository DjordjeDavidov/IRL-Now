import "server-only";

function bounded(name: string, fallback: number, minimum: number, maximum: number) {
  const raw = process.env[name];
  if (!raw || !/^\d+$/.test(raw)) return fallback;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= minimum && value <= maximum ? value : fallback;
}

function flag(name: string) {
  return process.env[name] === "true";
}

function onLoopback(value?: string) {
  try { return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(value ?? "").hostname); }
  catch { return false; }
}

const sandbox = flag("IRL_COMMERCIAL_SANDBOX") && !process.env.VERCEL &&
  onLoopback(process.env.IRL_AUTH_SITE_URL) && (process.env.NODE_ENV !== "production" || onLoopback(process.env.DATABASE_URL));

export const monetizationConfig = {
  version: "2026-12-28.v1",
  sandbox,
  checkout: sandbox && flag("IRL_SANDBOX_CHECKOUT"),
  promotions: sandbox && flag("IRL_SANDBOX_PROMOTIONS"),
  analytics: flag("IRL_BUSINESS_ANALYTICS") && (sandbox || process.env.NODE_ENV !== "production") &&
    (process.env.IRL_ANALYTICS_SECRET?.length ?? 0) >= 32,
  analyticsRetentionDays: bounded("IRL_ANALYTICS_RETENTION_DAYS", 90, 7, 180),
  gift: {
    enabled: sandbox && flag("IRL_SANDBOX_PREMIUM_GIFT"),
    days: bounded("IRL_PREMIUM_GIFT_DAYS", 90, 1, 365),
    eligibleSince: process.env.IRL_PREMIUM_GIFT_ELIGIBLE_SINCE ?? "",
  },
  prices: {
    EUR: bounded("IRL_SANDBOX_PREMIUM_EUR_MINOR", 399, 1, 100_000),
    RSD: bounded("IRL_SANDBOX_PREMIUM_RSD_MINOR", 49_900, 100, 10_000_000),
  },
  promotion: {
    cpmMinor: bounded("IRL_SANDBOX_CPM_EUR_MINOR", 400, 1, 50_000),
    minimum: bounded("IRL_SANDBOX_MIN_BUDGET_EUR_MINOR", 500, 1, 100_000),
    maximum: bounded("IRL_SANDBOX_MAX_BUDGET_EUR_MINOR", 1500, 1, 100_000),
    frequency: 2,
    organicSpacing: 10,
  },
  ai: {
    enabled: flag("IRL_AI_PROVIDER_ENABLED") && !flag("IRL_AI_KILL_SWITCH"),
    free: bounded("IRL_AI_FREE_MONTHLY", 10, 0, 1000),
    premium: bounded("IRL_AI_PREMIUM_MONTHLY", 100, 0, 5000),
    day: bounded("IRL_AI_DAILY_USD_MICROS", 2_000_000, 0, 500_000_000),
    month: bounded("IRL_AI_MONTHLY_USD_MICROS", 20_000_000, 0, 2_000_000_000),
    features: {
      search: bounded("IRL_AI_SEARCH_MONTHLY_USD_MICROS", 18_000_000, 0, 2_000_000_000),
      "now-format": bounded("IRL_AI_NOW_MONTHLY_USD_MICROS", 1_000_000, 0, 2_000_000_000),
    },
    platformPerMinute: bounded("IRL_AI_PLATFORM_REQUESTS_PER_MINUTE", 25, 0, 250),
    accountPerMinute: bounded("IRL_AI_ACCOUNT_REQUESTS_PER_MINUTE", 3, 0, 25),
    warningPercent: bounded("IRL_AI_WARNING_PERCENT", 80, 1, 99),
  },
} as const;

export type AiFeature = keyof typeof monetizationConfig.ai.features;

export function utcPeriods(now: Date) {
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return { day, month };
}
