import "server-only";

// Standard paid Gemini Developer API list prices. USD micros per million tokens.
const flashLite = {
  model: "gemini-3.5-flash-lite",
  version: "google-standard-2026-12-28",
  input: 300_000,
  output: 2_500_000,
  maxInput: 1_048_576,
  maxOutput: 65_536,
} as const;

type Price = { model: string; version: string; input: number; output: number; maxInput: number; maxOutput: number };

export function aiPricing(): Price | null {
  const model = process.env.IRL_AI_MODEL ?? flashLite.model;
  if (model !== flashLite.model) return null;
  const version = process.env.IRL_AI_PRICE_VERSION ?? flashLite.version;
  const input = Number(process.env.IRL_AI_INPUT_USD_MICROS_PER_MTOK ?? flashLite.input);
  const output = Number(process.env.IRL_AI_OUTPUT_USD_MICROS_PER_MTOK ?? flashLite.output);
  if (!Number.isSafeInteger(input) || !Number.isSafeInteger(output) || input < flashLite.input ||
    output < flashLite.output || input > 100_000_000 || output > 100_000_000) return null;
  const reviewedDefault = version === flashLite.version && input === flashLite.input && output === flashLite.output;
  if (!reviewedDefault && !/^ops-\d{4}-\d{2}-\d{2}[-\w]{0,20}$/.test(version)) return null;
  return { ...flashLite, version, input, output };
}

export function costMicros(input: number, outputIncludingThinking: number, pricing: Price = flashLite) {
  // Use the full standard input price as a conservative estimate for cached tokens.
  return Math.ceil((input * pricing.input + outputIncludingThinking * pricing.output) / 1_000_000);
}

export function tokenCount(value: number | undefined) {
  return value !== undefined && Number.isSafeInteger(value) && value >= 0 && value <= 2_147_483_647 ? value : null;
}

export function estimateFromUsage(usage: {
  promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number;
  totalTokenCount?: number; cachedContentTokenCount?: number;
} | undefined, price: Price = flashLite) {
  const input = tokenCount(usage?.promptTokenCount);
  const output = tokenCount(usage?.candidatesTokenCount);
  const thought = tokenCount(usage?.thoughtsTokenCount);
  const total = tokenCount(usage?.totalTokenCount);
  const cached = tokenCount(usage?.cachedContentTokenCount);
  const billableOutput = input !== null && total !== null && total >= input + (output ?? 0) + (thought ?? 0) ? total - input
    : output !== null && thought !== null ? output + thought : null;
  return {
    input_tokens: input, output_tokens: output, reasoning_tokens: thought, cached_tokens: cached,
    estimated_micros: input === null || billableOutput === null ? null : costMicros(input, billableOutput, price),
  };
}
