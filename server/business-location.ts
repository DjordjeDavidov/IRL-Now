import "server-only";

import { businessLocation } from "@/lib/onboarding";
import { verifiedLocation } from "@/server/location-service";

export function confirmedBusinessLocation(userId: string, address: string, receipt: unknown) {
  const chosen = verifiedLocation(receipt, userId, "place");
  if (!chosen?.point || chosen.source !== "geoapify" || chosen.address !== address) return null;
  const parsed = businessLocation.safeParse({ ...chosen.point, address: chosen.address, city: chosen.city, country: chosen.country });
  return parsed.success ? parsed.data : null;
}
