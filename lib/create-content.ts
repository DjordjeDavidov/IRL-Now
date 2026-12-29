import { planDateTime } from "@/lib/plans";

export const createTypes = ["plan", "post", "moment", "alert", "poll"] as const;
export type CreateType = (typeof createTypes)[number];

export type CreateCommunity = { id: string; name: string; slug: string; visibility: "PUBLIC" | "PRIVATE" };
export type LinkablePlan = { id: string; title: string; invite_visibility: "PUBLIC" | "FOLLOWERS_FRIENDS" | "PRIVATE" };

export function readCreateType(value: unknown): CreateType {
  return createTypes.find((type) => type === value) ?? "plan";
}

export function myPlansHref(from: unknown, past = false) {
  const params = new URLSearchParams();
  if (past) params.set("tab", "past");
  if (from === "profile") params.set("from", "profile");
  return params.size ? `/my-plans?${params}` : "/my-plans";
}

export function myPlansBack(from: unknown) {
  return from === "profile" ? "/profile" : "/home";
}

export function createBack(from: unknown, community?: CreateCommunity | null) {
  if (community) return `/communities/${encodeURIComponent(community.slug)}`;
  if (from === "profile") return "/profile";
  if (from === "moments") return "/moments";
  if (from === "my-plans") return "/my-plans";
  if (from === "my-plans-profile") return myPlansHref("profile");
  return "/home";
}

// An experience date is stored at noon in the same calendar used for plans.
export function composerTime(type: Exclude<CreateType, "plan" | "moment">, value: string) {
  if (!value) return null;
  if (type === "post") return planDateTime(value, "12:00");
  const [day, time, extra] = value.split("T");
  return day && time && extra === undefined ? planDateTime(day, time) : null;
}
