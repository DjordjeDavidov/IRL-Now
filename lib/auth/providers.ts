import "server-only";
import { authConfig, providerAllowed } from "./config";

export async function socialProviderAvailability() {
  const config = authConfig();
  const unavailable = { google: false, apple: false };
  if (!config) return unavailable;

  try {
    const response = await fetch(new URL("/auth/v1/settings", config.url), {
      headers: { apikey: config.key },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return unavailable;
    const { external } = await response.json();
    return {
      google: providerAllowed("google") && external?.google === true,
      apple: providerAllowed("apple") && external?.apple === true,
    };
  } catch {
    return unavailable;
  }
}
