import "server-only";

import { parsePublicPin, type Coordinates } from "@/lib/discover";
import type { PlanFormValues } from "@/lib/plans";
import type { PublicLocationDetails } from "@/lib/location";
import { verifiedLocation } from "./location-service";

type Resolved = { point?: Coordinates | null; details?: PublicLocationDetails; error?: string };

export function resolvePlanLocation(userId: string, values: PlanFormValues, publiclyVisible: boolean): Resolved {
  if (values.shareProviderPoint === "yes") {
    const location = verifiedLocation(values.venueReceipt, userId, "place");
    if (!publiclyVisible || !location?.point || location.address !== values.venue
        || location.city !== values.city || location.country !== values.country) {
      return { error: "Select the public venue again, or choose a manual meeting point." };
    }
    return { point: location.point, details: {
      name: location.name, address: location.address, countryCode: location.countryCode,
      providerId: location.providerId, credit: location.credit, source: "geoapify", verification: "provider-selected",
    } };
  }
  const pin = parsePublicPin(values.publicPin ?? "", values.venue, values.city, values.country, publiclyVisible);
  if (pin.error) return { error: pin.error };
  return { point: pin.point };
}
