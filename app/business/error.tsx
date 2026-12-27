"use client";

import { ProfileRouteError } from "@/components/profile/profile-route-state";

export default function Error({ reset }: { reset: () => void }) {
  return <ProfileRouteError reset={reset} title="Business information could not load" />;
}
