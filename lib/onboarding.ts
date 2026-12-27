import { z } from "zod";
import { businessFields } from "@/lib/business";

export const personalSteps = ["Your age", "Make it yours", "What are you into?", "Where are you based?", "Your privacy"];
export const businessSteps = ["Your business", "Public location", "Contact & updates"];
export type OnboardingIntent = "PERSONAL" | "BUSINESS";
export const onboardingIntent = z.enum(["PERSONAL", "BUSINESS"]);

export const personalIdentity = z.object({
  name: z.string().trim().min(2, "Enter at least 2 characters for your display name.").max(100),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,30}$/, "Use 3 to 30 letters, numbers or underscores."),
});
export const personalInterests = z.array(z.uuid()).max(50);
export const personalLocation = z.object({ city: z.string().trim().max(100), country: z.string().trim().max(100) });
export const personalVisibility = z.enum(["PRIVATE", "PUBLIC"]);

const photo = z.object({ url: z.string(), path: z.string() });
export const businessBasics = businessFields.pick({ name: true, category: true, description: true }).extend({
  description: z.string().trim().min(1, "Describe your business.").max(2500),
});
export const businessContact = z.object({
  publicEmail: z.email("Enter a valid public business email.").max(120),
  website: businessFields.shape.website,
  emailUpdates: z.boolean(),
});
export const businessLocation = z.object({
  address: z.string().min(1).max(255), city: z.string().min(1).max(100), country: z.string().min(1).max(100),
  latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180),
});

export const onboardingDraft = z.object({
  identity: personalIdentity.optional(), avatar: photo.optional(), interests: personalInterests.optional(), favorites: z.array(z.uuid()).max(12).optional(),
  city: personalLocation.optional(), visibility: personalVisibility.optional(),
  business: businessBasics.optional(), logo: photo.optional(), cover: photo.optional(), venue: businessLocation.optional(),
});
export type OnboardingDraft = z.infer<typeof onboardingDraft>;

export const minimumPersonalAge = 18;

export function isEligibleBirthday(value: string, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const birth = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(+birth) || birth.toISOString().slice(0, 10) !== value || birth.getUTCFullYear() < 1900) return false;
  const adultYear = now.getUTCFullYear() - minimumPersonalAge;
  const adultCutoff = `${adultYear}-${now.toISOString().slice(5, 10)}`;
  return value <= adultCutoff;
}
