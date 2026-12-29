import { z } from "zod";
import { getImageUploadError } from "@/lib/image-upload";

export const planTimeZone = "Europe/Belgrade";

const localTimeFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: planTimeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  hourCycle: "h23",
});
const dayFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: planTimeZone, weekday: "long", month: "short", day: "numeric",
});
const timeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: planTimeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function planLocalTime(date: Date) {
  const [day, time] = localTimeFormat.format(date).split(" ");
  return { day, time };
}

export function planDateTime(day: string, time: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const utc = Date.parse(`${day}T${time}:00Z`);
  if (!Number.isFinite(utc)) return null;
  // Belgrade's two offsets. Round-tripping rejects impossible dates and DST gaps.
  for (const offset of [2, 1]) {
    const instant = new Date(utc - offset * 3_600_000);
    const local = planLocalTime(instant);
    if (local.day === day && local.time === time) return instant;
  }
  return null;
}

export function formatPlanDate(date: Date) {
  return `${dayFormat.format(date)} · ${timeFormat.format(date)}`;
}

export type PlanActivityStatus = "OPEN" | "FULL" | "CANCELLED" | "COMPLETED";

export function planState(status: PlanActivityStatus, start: Date, count: number, capacity: number | null, now: Date) {
  if (status === "CANCELLED") return "cancelled";
  if (status === "COMPLETED" || start <= now) return "ended";
  if (status === "FULL" || (capacity !== null && count >= capacity)) return "full";
  return "open";
}

export function planCapacityStatus(capacity: number | null, count: number) {
  return capacity !== null && count >= capacity ? "FULL" as const : "OPEN" as const;
}

export function planSpotsLeft(capacity: number | null, count: number) {
  return capacity === null ? null : Math.max(0, capacity - count);
}

export function planCapacityLabel(capacity: number | null, count: number) {
  return capacity === null ? String(count) : `${count}/${capacity}`;
}

export function planVisibilityLabel(audience: "PUBLIC" | "FOLLOWERS_FRIENDS" | "PRIVATE", community?: { name: string; visibility: "PUBLIC" | "PRIVATE" } | null) {
  if (audience === "PRIVATE") return "Only me";
  if (community?.visibility === "PRIVATE") return `Members of ${community.name}`;
  return audience === "FOLLOWERS_FRIENDS" ? "Followers & friends" : "Public";
}

const optionalUuid = z.union([z.uuid(), z.literal("")]);
const title = z.string().trim().min(1, "Enter a plan name.").max(140);
const description = z.string().trim().max(2000, "Use 2,000 characters or fewer.");
const basics = z.object({ title, description, categoryId: z.uuid("Choose a category.") });
const location = z.object({
  day: z.string(),
  time: z.string(),
  venue: z.string().trim().min(1, "Enter a venue or meeting point.").max(255),
  city: z.string().trim().min(1, "Enter a city.").max(100),
  country: z.string().trim().max(100),
  publicPin: z.string().max(80).optional(),
  cityReceipt: z.string().max(4096).optional(),
  venueReceipt: z.string().max(4096).optional(),
  shareProviderPoint: z.enum(["", "yes"]).optional(),
});
const people = z.object({
  capacity: z.string().trim().regex(/^[1-9]\d{0,3}$/, "Enter a capacity from 1 to 9,999."),
  audience: z.enum(["public", "followers", "community"]),
  communityId: optionalUuid,
});

export const planFormFields = basics.extend(location.shape).extend(people.shape);
export const editPlanFields = planFormFields.extend({
  categoryId: optionalUuid,
  venue: z.string().trim().max(255),
  city: z.string().trim().max(100),
  capacity: z.union([people.shape.capacity, z.literal("")]),
});

export type PlanFormValues = z.input<typeof planFormFields>;
export type PlanFormErrors = Partial<Record<keyof PlanFormValues | "image", string>>;
export type PlanFormState = { message?: string; errors?: PlanFormErrors };

export const planSteps = ["Basics", "When & where", "People"] as const;
const stepFields = [basics, location, people] as const;
type Validation = { errors: PlanFormErrors; values: PlanFormValues | null; startsAt: Date | null };

export function validatePlanForm(values: PlanFormValues, now: Date, step?: number, edit = false): Validation {
  const schema = edit ? editPlanFields : step === undefined ? planFormFields : stepFields[step];
  const parsed = schema.safeParse(values);
  const errors: PlanFormErrors = {};

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof PlanFormValues;
      errors[key] ??= issue.message;
    }
  }

  const startsAt = planDateTime(values.day, values.time);
  if (step === undefined || step === 1) {
    if (!startsAt) errors.time = "Choose a valid date and start time.";
    else if (startsAt <= now) errors.time = "Choose a start time in the future.";
  }
  if ((step === undefined || step === 2) && values.audience === "community" && !values.communityId) {
    errors.communityId = "Choose a private community.";
  }
  return { errors, values: parsed.success && step === undefined ? parsed.data as PlanFormValues : null, startsAt };
}

export function planCoverError(file: File | null, publicAudience: boolean) {
  if (!file || file.size === 0) return null;
  if (!publicAudience) return "Restricted plans use category artwork.";
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return "Choose a JPG, PNG, or WebP photo.";
  return getImageUploadError(file, { label: "Cover photo" });
}
