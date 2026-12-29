import "server-only";

import { GoogleGenAI, ThinkingLevel, type GenerateContentConfig } from "@google/genai";
import { prisma } from "@/lib/prisma";
import { getMembership } from "@/server/membership";
import { aiPricing, costMicros, estimateFromUsage } from "@/server/ai-pricing";
import { monetizationConfig, utcPeriods, type AiFeature } from "@/server/monetization-config";
import { hasMonetization } from "@/server/monetization-schema";

export class AiUnavailable extends Error {
  constructor(readonly reason: "disabled" | "quota" | "budget" | "rate" | "duplicate") { super(reason); }
}

const attemptWindow = 90_000;

export async function aiMonthlySearches(account: string, now = new Date()) {
  if (!await hasMonetization()) return null;
  return prisma.ai_search_runs.count({ where: { account_id: account, state: "SUCCESS", started_at: { gte: utcPeriods(now).month } } });
}

export async function withAiSearchRun<T>(account: string, requestId: string | undefined, work: () => Promise<T>) {
  if (!monetizationConfig.ai.enabled || !await hasMonetization()) throw new AiUnavailable("disabled");
  const run = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"ai-quota:" + account}))`;
    const now = new Date();
    const { month } = utcPeriods(now);
    const allow = await getMembership(account, tx, now);
    const maximum = allow.premium ? monetizationConfig.ai.premium : monetizationConfig.ai.free;
    if (requestId && await tx.ai_search_runs.findUnique({ where: { id: requestId }, select: { id: true } })) throw new AiUnavailable("duplicate");
    const current = await tx.ai_search_runs.count({ where: {
      account_id: account, started_at: { gte: month },
      OR: [{ state: "SUCCESS" }, { state: "RUNNING", expires_at: { gt: now } }],
    } });
    if (current >= maximum) throw new AiUnavailable("quota");
    return tx.ai_search_runs.create({
      data: { id: requestId, account_id: account, state: "RUNNING", started_at: now, expires_at: new Date(now.getTime() + attemptWindow) },
      select: { id: true },
    });
  });
  try {
    const result = await work();
    await prisma.ai_search_runs.update({ where: { id: run.id }, data: { state: "SUCCESS" } });
    return result;
  } catch (error) {
    await prisma.ai_search_runs.updateMany({ where: { id: run.id, state: "RUNNING" }, data: { state: "FAILED" } }).catch(() => undefined);
    throw error;
  }
}

type SpendRow = { day_cost: number; month_cost: number; feature_cost: number; minute_calls: number; actor_calls: number };

async function spend(tx: Pick<typeof prisma, "$queryRaw">, feature: AiFeature, account: string | null, now: Date) {
  const { day, month } = utcPeriods(now);
  const minute = new Date(now.getTime() - 60_000);
  const [row] = await tx.$queryRaw<SpendRow[]>`
    SELECT
      COALESCE(SUM(COALESCE(estimated_micros, reserved_micros)) FILTER (WHERE started_at >= ${day}), 0)::float8 AS day_cost,
      COALESCE(SUM(COALESCE(estimated_micros, reserved_micros)) FILTER (WHERE started_at >= ${month}), 0)::float8 AS month_cost,
      COALESCE(SUM(COALESCE(estimated_micros, reserved_micros)) FILTER (WHERE feature = ${feature} AND started_at >= ${month}), 0)::float8 AS feature_cost,
      COUNT(*) FILTER (WHERE started_at >= ${minute})::integer AS minute_calls,
      COUNT(*) FILTER (WHERE started_at >= ${minute} AND account_id IS NOT DISTINCT FROM ${account}::uuid)::integer AS actor_calls
    FROM public.ai_provider_attempts
    WHERE started_at >= LEAST(${month}, ${minute})
  `;
  return row;
}

export async function reserveAiAttempt(feature: AiFeature, account: string | null, reservedMicros: number) {
  const pricing = aiPricing();
  if (!pricing || !monetizationConfig.ai.enabled || !await hasMonetization()) throw new AiUnavailable("disabled");
  const limits = monetizationConfig.ai;
  return prisma.$transaction(async (tx) => {
    // All workers reserve before sending. Pending or unmetered attempts retain their conservative estimate.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('irl-ai-provider-spend-v1'))`;
    const usage = await spend(tx, feature, account, new Date());
    if (usage.minute_calls >= limits.platformPerMinute || usage.actor_calls >= limits.accountPerMinute) throw new AiUnavailable("rate");
    if (usage.day_cost + reservedMicros > limits.day || usage.month_cost + reservedMicros > limits.month ||
      usage.feature_cost + reservedMicros > limits.features[feature]) throw new AiUnavailable("budget");
    return tx.ai_provider_attempts.create({ data: { account_id: account, feature, model: pricing.model,
      pricing_version: pricing.version, state: "RESERVED", reserved_micros: reservedMicros }, select: { id: true } });
  });
}

export async function aiUsageOverview(account: string | null, feature: AiFeature, now = new Date()) {
  if (!await hasMonetization()) return null;
  const { month, day } = utcPeriods(now);
  const [usage, rows, today, cache] = await Promise.all([
    spend(prisma, feature, account, now),
    prisma.ai_provider_attempts.groupBy({ by: ["feature", "model", "effective_model", "state"], where: {
      started_at: { gte: month }, ...(account ? { account_id: account } : {}),
    }, _sum: { estimated_micros: true, input_tokens: true, output_tokens: true, reasoning_tokens: true, cached_tokens: true },
    _avg: { duration_ms: true }, _count: { _all: true, estimated_micros: true } }),
    prisma.ai_provider_attempts.count({ where: { started_at: { gte: day }, ...(account ? { account_id: account } : {}) } }),
    account ? null : prisma.ai_cache_days.findMany({ where: { day: { gte: month } }, orderBy: { day: "asc" } }),
  ]);
  const limits = monetizationConfig.ai;
  const warnings = Math.max(
    usage.day_cost / Math.max(1, limits.day), usage.month_cost / Math.max(1, limits.month),
    usage.feature_cost / Math.max(1, limits.features[feature]),
  ) * 100 >= limits.warningPercent;
  return { rows, today, cache, ...(account ? {} : { usage, warnings }) };
}

export async function recordAiCache(feature: AiFeature, hit: boolean) {
  if (!monetizationConfig.ai.enabled || !await hasMonetization()) return;
  const { day } = utcPeriods(new Date());
  const field = hit ? "hits" : "misses";
  await prisma.ai_cache_days.upsert({ where: { day_feature: { day, feature } },
    create: { day, feature, [field]: 1 }, update: { [field]: { increment: 1 } } }).catch(() => undefined);
}

type JsonConfig = Pick<GenerateContentConfig, "responseSchema" | "temperature"> & { maxOutputTokens: number };

export async function generateManagedJson<T>(feature: AiFeature, account: string | null, prompt: string,
  config: JsonConfig, parse: (value: string) => T) {
  const apiKey = process.env.GEMINI_API_KEY;
  const pricing = aiPricing();
  const bytes = Buffer.byteLength(prompt, "utf8");
  if (!apiKey || !pricing || !monetizationConfig.ai.enabled || bytes > 160_000) throw new AiUnavailable("disabled");
  const client = new GoogleGenAI({ apiKey, httpOptions: { retryOptions: { attempts: 1 } } });
  const maxOutputTokens = Math.min(config.maxOutputTokens, 4096);
  // Include schema/system overhead and the full possible reasoning allowance until provider usage is known.
  const reservation = costMicros(Math.min(pricing.maxInput, bytes * 2 + 8192), pricing.maxOutput);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const row = await reserveAiAttempt(feature, account, reservation);
    const start = Date.now();
    let metadata: Parameters<typeof estimateFromUsage>[0];
    let effective: string | null = null;
    let finished = false;
    try {
      const response = await client.models.generateContent({ model: pricing.model, contents: prompt, config: {
        ...config, maxOutputTokens, responseMimeType: "application/json",
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        abortSignal: AbortSignal.timeout(8_000),
      } });
      metadata = response.usageMetadata;
      effective = response.modelVersion?.slice(0, 120) ?? null;
      const parsed = parse(response.text ?? "");
      await prisma.ai_provider_attempts.update({ where: { id: row.id }, data: {
        ...estimateFromUsage(metadata, pricing), effective_model: effective, duration_ms: Date.now() - start, state: "SUCCESS",
      } });
      finished = true;
      return parsed;
    } catch (error) {
      if (!finished) await prisma.ai_provider_attempts.updateMany({ where: { id: row.id, state: "RESERVED" }, data: {
        ...estimateFromUsage(metadata, pricing), effective_model: effective, duration_ms: Date.now() - start, state: "FAILED",
      } }).catch(() => undefined);
      const status = typeof error === "object" && error !== null ? Reflect.get(error, "status") : undefined;
      if (attempt === 1 || ![429, 500, 502, 503, 504].includes(status)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  throw new AiUnavailable("disabled");
}
