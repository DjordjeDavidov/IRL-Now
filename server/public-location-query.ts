import "server-only";

import { prisma } from "@/lib/prisma";
import { publicCommunityWhere, visibleActivityWhere } from "@/server/content-access";
import { hasPublicLocationDetails, hasPublicPlanLocations } from "@/server/activity-map-config";

export async function getPublicPlanLocation(viewerId: string, planId: string) {
  if (!await hasPublicPlanLocations()) return null;
  const detailsEnabled = await hasPublicLocationDetails();
  const location = await prisma.activity_public_locations.findFirst({
    where: {
      activity_id: planId,
      activities: { is: { ...visibleActivityWhere(viewerId), invite_visibility: "PUBLIC",
        OR: [{ community_id: null }, { communities: { is: publicCommunityWhere(viewerId) } }] } },
    },
    select: { latitude: true, longitude: true, ...(detailsEnabled && { location_details: true }) },
  });
  const details = location?.location_details;
  const credit = details && typeof details === "object" && !Array.isArray(details) && details.source === "geoapify"
    ? (typeof details.credit === "string" ? details.credit : "") : undefined;
  return location ? { point: { latitude: location.latitude, longitude: location.longitude }, credit } : null;
}
