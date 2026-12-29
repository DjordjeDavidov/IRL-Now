export const momentCaptionMax = 280;
export const maxFriendTags = 5;
export const momentAudience = ["PUBLIC", "FOLLOWERS_FRIENDS", "PRIVATE"] as const;
export type MomentAudience = typeof momentAudience[number];

export function momentWindowHours(value?: string) {
  const hours = Number(value);
  return Number.isInteger(hours) && hours >= 1 && hours <= 168 ? hours : 24;
}

export function experienceDate(value: string, today = new Date()) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T12:00:00Z`);
  const currentDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Belgrade", year: "numeric", month: "2-digit", day: "2-digit" }).format(today);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && value <= currentDay ? date : undefined;
}
