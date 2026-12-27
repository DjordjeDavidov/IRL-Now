import "server-only";

import { localPart, nowCities, type ContextPreference, type Weather } from "@/lib/now-mode";

const lifetime = 15 * 60_000;
const current = new Map<string, { until: number; promise: Promise<Weather> }>();

export function forecastCondition(value: unknown): Weather {
  if (!value || typeof value !== "object") return null;
  const code = (value as { weather_code?: unknown }).weather_code;
  if (typeof code !== "number" || !Number.isInteger(code) || (code < 0 || code > 99)) return null;
  if ([95, 96, 99, 56, 57, 66, 67].includes(code)) return "severe";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "snow";
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) return "rain";
  return [0, 1, 2, 3, 45, 48].includes(code) ? "clear" : null;
}

async function weatherFor(city: typeof nowCities[number]): Promise<Weather> {
  try {
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.search = new URLSearchParams({ latitude: String(city.latitude), longitude: String(city.longitude), current: "weather_code", forecast_days: "1" }).toString();
    const response = await fetch(url, { signal: AbortSignal.timeout(1800), cache: "no-store" });
    return response.ok ? forecastCondition((await response.json()).current) : null;
  } catch {
    return null;
  }
}

export async function nowWeather(): Promise<Record<string, Weather>> {
  if (process.env.IRL_NOW_WEATHER !== "open-meteo") return {};
  return Object.fromEntries(await Promise.all(nowCities.map(async (city) => {
    let entry = current.get(city.id);
    const now = Date.now();
    if (!entry || entry.until <= now) {
      entry = { until: now + lifetime, promise: weatherFor(city) };
      current.set(city.id, entry);
    }
    return [city.id, await entry.promise] as const;
  })));
}

let ranking: { until: number; result: Promise<ContextPreference> } | undefined;

async function formatPreference(apiKey: string, hour: number): Promise<ContextPreference> {
  try {
    const { GoogleGenAI } = await import("@google/genai");
    const model = new GoogleGenAI({ apiKey });
    const response = await model.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `For civil hour ${hour} (0–23), suggest an activity-format ordering from fixed options online, indoors, outdoors. Return a JSON object with those three keys and integer values from -3 to 3. Consider generic time-of-day suitability only. Do not add keys or claim venue availability.`,
      config: { abortSignal: AbortSignal.timeout(2000), responseMimeType: "application/json", temperature: 0,
        maxOutputTokens: 128, thinkingConfig: { thinkingBudget: 0 } },
    });
    const value: unknown = JSON.parse(response.text ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const validated: ContextPreference = {};
    for (const key of ["online", "indoors", "outdoors"] as const) {
      const score: unknown = Reflect.get(value, key);
      if (typeof score === "number" && Number.isInteger(score) && Math.abs(score) <= 3) validated[key] = score;
    }
    return validated;
  } catch {
    return {};
  }
}

export function nowFormatPreference(): Promise<ContextPreference> {
  const key = process.env.GEMINI_API_KEY;
  if (process.env.IRL_NOW_GEMINI !== "true" || !key) return Promise.resolve({});
  const now = Date.now();
  if (!ranking || ranking.until <= now) {
    ranking = { until: now + 30 * 60_000, result: formatPreference(key, localPart(now).hour) };
  }
  return ranking.result;
}
