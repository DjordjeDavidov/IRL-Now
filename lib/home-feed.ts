export type HomeFeedTab = "for-you" | "following";

export function parseHomeFeedTab(value: unknown): HomeFeedTab {
  return value === "following" ? "following" : "for-you";
}

const timeZone = "Europe/Belgrade";
const dayFormat = new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "numeric", day: "numeric" });
const dateFormat = new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short" });
const timeFormat = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" });

function localCalendarDay(date: Date) {
  const [day, month, year] = dayFormat.format(date).split("/").map(Number);
  return Date.UTC(year, month - 1, day);
}

export function homeActivityPriority(start: Date, now: Date) {
  const daysAway = (localCalendarDay(start) - localCalendarDay(now)) / 86_400_000;
  return daysAway === 0 ? 0 : daysAway === 1 ? 1 : 2;
}

export function formatHomeActivityTime(start: Date, now?: Date) {
  const day = now ? homeActivityPriority(start, now) : 2;
  const label = day === 0 ? "Today" : day === 1 ? "Tomorrow" : dateFormat.format(start);
  return `${label} · ${timeFormat.format(start)}`;
}

export function homeMatchTone(percentage: number) {
  if (percentage >= 85) return "high";
  if (percentage >= 70) return "medium";
  return "low";
}
