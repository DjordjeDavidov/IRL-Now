import "server-only";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { mapRevisionCookie } from "@/lib/discover-map-cache";

export async function invalidateDiscoverMap() {
  const store = await cookies();
  // A public change marker only. Authorization is always checked by the map endpoint.
  store.set(mapRevisionCookie, randomUUID(), { path: "/", sameSite: "lax", maxAge: 86400 });
}
