import { z } from "zod";

export const businessCategories = {
  food: "Restaurants & cafés",
  nightlife: "Nightclubs & bars",
  cinema: "Cinemas",
  sports: "Sports & fitness",
  entertainment: "Entertainment venues",
  events: "Concert & event venues",
  culture: "Arts & culture",
  other: "Other business",
} as const;

export type BusinessCategory = keyof typeof businessCategories;

const httpLink = z.string().trim().max(2048).refine((value) => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch {
    return false;
  }
}, "Enter a full website link beginning with https:// or http://.");

export const businessFields = z.object({
  name: z.string().trim().min(2).max(100),
  category: z.enum(Object.keys(businessCategories) as [BusinessCategory, ...BusinessCategory[]]),
  description: z.string().trim().max(2500),
  address: z.string().trim().min(1).max(255),
  website: httpLink,
  contact: z.string().trim().max(120),
});

export const businessEventFields = z.object({
  title: z.string().trim().min(2).max(140),
  description: z.string().trim().max(2500),
  categoryId: z.uuid(),
  date: z.string(),
  time: z.string(),
  timezone: z.string().trim().max(80),
  price: z.string().trim().max(100),
  booking: httpLink,
});

function localFormatter(timeZone: string) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
}

export function businessEventLocalTime(instant: Date, timeZone: string) {
  const [date, time] = localFormatter(timeZone).format(instant).split(" ");
  return { date, time };
}

export function businessEventInstant(date: string, time: string, timeZone: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time) || !/^[A-Za-z][A-Za-z0-9_+/-]+$/.test(timeZone)) return null;
  const wallTime = Date.parse(`${date}T${time}:00Z`);
  if (!Number.isFinite(wallTime)) return null;
  try {
    const offsetFormat = new Intl.DateTimeFormat("en", { timeZone, timeZoneName: "longOffset" });
    const day = 86_400_000;
    const offsets = new Set([-day, 0, day].map((shift) => {
      const name = offsetFormat.formatToParts(wallTime + shift).find((part) => part.type === "timeZoneName")?.value;
      const offset = name?.match(/^GMT([+-])(\d{2}):(\d{2})$/);
      return offset ? (offset[1] === "-" ? -1 : 1) * (Number(offset[2]) * 60 + Number(offset[3])) : 0;
    }));
    const candidates = [...offsets].map((offset) => new Date(wallTime - offset * 60_000)).filter((instant) => {
      const local = businessEventLocalTime(instant, timeZone);
      return local.date === date && local.time === time;
    });
    return candidates.length === 1 ? candidates[0] : null;
  } catch {
    return null;
  }
}

export function businessNameForCategory(category: string) {
  return businessCategories[category as BusinessCategory] ?? "Business";
}

export function businessEventHref(businessId: string, eventId: string) {
  return `/business/${businessId}/events/${eventId}`;
}
