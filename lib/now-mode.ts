export const nowModes = ["IN_PERSON", "ONLINE", "BOTH"] as const;
export const nowSettings = ["ANY", "INDOOR", "OUTDOOR"] as const;
export type NowMode = typeof nowModes[number];
export type VenueSetting = typeof nowSettings[number];
export type Weather = "clear" | "rain" | "snow" | "severe" | null;
export type ContextPreference = Partial<Record<"online" | "indoors" | "outdoors", number>>;
export const maxNowOffers = 3;
export const nowBatchSize = 160;
const minute = 60_000;

export const nowCities = [
  { id: "belgrade", label: "Belgrade", latitude: 44.817, longitude: 20.46, area: [["center", "City center", 0, 0], ["karaburma", "Karaburma", 4, 1], ["novi-beograd", "Novi Beograd", -4, 1], ["zarkovo", "Žarkovo", -4, -6], ["vozdovac", "Voždovac", 2, -5], ["zemun", "Zemun", -7, 4], ["vracar", "Vračar", 1, -2]] },
  { id: "novi-sad", label: "Novi Sad", latitude: 45.267, longitude: 19.833, area: [["center", "City center", 0, 0], ["liman", "Liman", 0, -2], ["detelinara", "Detelinara", -3, 1], ["petrovaradin", "Petrovaradin", 3, -1]] },
  { id: "nis", label: "Niš", latitude: 43.32, longitude: 21.895, area: [["center", "City center", 0, 0], ["durlan", "Durlan", 3, 1], ["palilula", "Palilula", -2, -2]] },
] as const;

export type CatalogInterest = { id: string; name: string; key: string; categories: string[]; aliases: string[]; specific: boolean };
export type InterestChoice = CatalogInterest & { favorite?: boolean };
export type TimeSpan = { start: number; end: number };
export type PoolUser = {
  id: string; until: number; mode: NowMode; city: string; area: string; travel: number; setting: VenueSetting; freeOnly: boolean;
  interests: InterestChoice[]; commitments: TimeSpan[]; offers: string[];
};
export type NowSlot = TimeSpan & {
  interestId: string; key: string; mode: Exclude<NowMode, "BOTH">; city: string; area: string; setting: VenueSetting; capacity: number;
};
type Recruiting = NowSlot & { id: string; reserved: string[]; previous: string[] };
export type Allocation = { slot: NowSlot; groupId?: string; invite: string[] };

export const normalizeInterest = (text: string) => text.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export function findCatalogMatches(catalog: CatalogInterest[], query: string) {
  const term = normalizeInterest(query);
  if (!term) return catalog;
  const ranked = catalog.flatMap((interest) => {
    const names = [interest.name, interest.key, ...interest.aliases].map(normalizeInterest);
    const score = names.includes(term) ? 3 : names.some((name) => name.startsWith(term)) ? 2
      : [...names, ...interest.categories.map(normalizeInterest)].some((name) => name.includes(term)) ? 1 : 0;
    return score ? [{ interest, score }] : [];
  });
  return ranked.sort((a, b) => b.score - a.score || a.interest.name.localeCompare(b.interest.name)).map(({ interest }) => interest);
}

export const areaName = (city: string, area: string) => nowCities.find((item) => item.id === city)?.area.find(([key]) => key === area)?.[1];
export const cityName = (city: string) => nowCities.find((item) => item.id === city)?.label;
export const overlap = (left: TimeSpan, right: TimeSpan) => left.start < right.end && right.start < left.end;
export const offerKey = (mode: string, key: string) => `${mode}:${key}`;
export const blockKey = (left: string, right: string) => [left, right].sort().join(":");

export function localPart(now: number, timeZone = "Europe/Belgrade") {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { day: `${part("year")}-${part("month")}-${part("day")}`, hour: Number(part("hour")) };
}

export function availabilityEnd(now: number, duration: string, custom: string) {
  if (duration === "today") {
    const day = localPart(now).day;
    let start = now, end = now + 26 * 60 * minute;
    while (end - start > 1000) {
      const middle = Math.floor((start + end) / 2);
      if (localPart(middle).day === day) start = middle;
      else end = middle;
    }
    return end;
  }
  const minutes = duration === "60" || duration === "180" ? Number(duration) : duration === "custom" && /^\d{2,3}$/.test(custom) ? Number(custom) : 0;
  return minutes >= 30 && minutes <= 360 ? now + minutes * minute : null;
}

function travelKm(city: string, from: string, to: string) {
  const zones = nowCities.find((item) => item.id === city)?.area;
  const a = zones?.find(([key]) => key === from), b = zones?.find(([key]) => key === to);
  if (!a || !b) return Infinity;
  return from === to ? 0 : Math.hypot(a[2] - b[2], a[3] - b[3]) * 1.5;
}

function supportsMode(user: PoolUser, mode: NowSlot["mode"]) {
  return user.mode === "BOTH" || user.mode === mode;
}

const winter = new Set(["skiing", "snowboarding"]);
const outdoor = new Set(["hiking", "mountain-biking", "bungee-jumping", "zipline", "rafting", ...winter]);
const free = new Set(["hiking", "photography", "basketball", "football"]);
const freeGames = new Set(["league-of-legends", "valorant", "counter-strike-2", "fortnite", "dota-2", "the-sims"]);
const indoorSport = new Set(["basketball", "tennis", "volleyball", "table-tennis", "padel", "swimming"]);

export function formatOptions(interest: CatalogInterest, city: string, now: number, weather: Weather) {
  if (!interest.specific) return [];
  if (interest.categories.includes("Esports") || interest.categories.includes("Gaming") && interest.key !== "board-games") {
    return [{ mode: "ONLINE" as const, setting: "ANY" as const, minutes: interest.key === "league-of-legends" ? 40 : 35, capacity: interest.categories.includes("Esports") ? 5 : 4, score: localPart(now).hour >= 21 ? 14 : 7, free: false }];
  }
  const sport = interest.categories.includes("Sports");
  const settings: VenueSetting[] = outdoor.has(interest.key) ? ["OUTDOOR"] : indoorSport.has(interest.key) ? ["INDOOR", "OUTDOOR"] : ["INDOOR"];
  const hour = localPart(now).hour;
  return settings.flatMap((setting) => {
    const outside = setting === "OUTDOOR";
    const unsuitable = outside && (weather === "severe" || weather === "rain" && !winter.has(interest.key));
    if (unsuitable) return [];
    const score = (outside && !winter.has(interest.key) && (hour >= 21 || hour < 7) ? -15 : 0)
      + (outside && weather === "snow" && !winter.has(interest.key) ? -10 : 0)
      + (!outside && indoorSport.has(interest.key) ? 3 : 0);
    return [{ mode: "IN_PERSON" as const, setting, minutes: winter.has(interest.key) ? 90 : interest.key === "hiking" ? 60 : 35,
      capacity: sport ? 6 : 4, score, free: free.has(interest.key) && outside, city }];
  });
}

export function canFit(user: PoolUser, slot: NowSlot, now: number, weather: Weather) {
  const interest = user.interests.find((item) => item.key === slot.key && item.specific);
  if (!interest || !supportsMode(user, slot.mode) || user.until < slot.end || user.commitments.some((entry) => overlap(entry, slot))) return false;
  if (slot.mode === "ONLINE") return !user.freeOnly || freeGames.has(slot.key);
  if (user.city !== slot.city || (user.setting !== "ANY" && user.setting !== slot.setting)) return false;
  const rule = formatOptions(interest, user.city, now, weather).find((option) => option.mode === slot.mode && option.setting === slot.setting);
  if (!rule || (user.freeOnly && !rule.free)) return false;
  const km = travelKm(user.city, user.area, slot.area);
  if (user.until - now <= 90 * minute && user.area !== slot.area) return false;
  const minutes = km === 0 ? 8 : 10 + Math.ceil(km * 4);
  return km <= user.travel && now + minutes * minute <= slot.start && slot.end + minutes * minute <= user.until;
}

export function offerDeadline(user: PoolUser, slot: NowSlot) {
  if (slot.mode === "ONLINE") return slot.start;
  const km = travelKm(user.city, user.area, slot.area);
  return slot.start - (km === 0 ? 8 : 10 + Math.ceil(km * 4)) * minute;
}

export function allocateNowGroups(users: PoolUser[], recruiting: Recruiting[], blocks: Set<string>, weather: Record<string, Weather>, now: number, context: ContextPreference = {}): Allocation[] {
  const pool = users.slice(0, nowBatchSize);
  const used = new Map(pool.map((user) => [user.id, new Set(user.offers)]));
  const byInterest = new Map<string, PoolUser[]>();
  for (const user of pool) for (const key of new Set(user.interests.filter((interest) => interest.specific).map((interest) => interest.key))) {
    const existing = byInterest.get(key);
    if (existing) existing.push(user);
    else byInterest.set(key, [user]);
  }
  const result: Allocation[] = [];
  function inviteFor(slot: NowSlot, reserved: string[], previous: string[], lead?: PoolUser) {
    const next: string[] = [];
    const key = offerKey(slot.mode, slot.key);
    const source = byInterest.get(slot.key) ?? [];
    const ordered = lead ? [lead, ...source.filter(({ id }) => id !== lead.id)] : source;
    for (const user of ordered) {
      if (next.length + reserved.length >= slot.capacity) break;
      const offers = used.get(user.id);
      if (!offers || offers.size >= maxNowOffers || offers.has(key) || previous.includes(user.id) || reserved.includes(user.id)) continue;
      if (!canFit(user, slot, now, weather[slot.city] ?? null)) continue;
      if ([...reserved, ...next].some((id) => blocks.has(blockKey(id, user.id)))) continue;
      next.push(user.id);
    }
    return next;
  }
  function add(slot: NowSlot, invitations: string[], groupId?: string) {
    for (const id of invitations) used.get(id)?.add(offerKey(slot.mode, slot.key));
    result.push({ slot, invite: invitations, groupId });
  }
  for (const group of recruiting) {
    if (group.start <= now || group.reserved.length >= group.capacity) continue;
    const invitations = inviteFor(group, group.reserved, group.previous);
    if (invitations.length) add(group, invitations, group.id);
  }
  for (const user of pool) {
    const choices = user.interests.flatMap((interest) => formatOptions(interest, user.city, now, weather[user.city] ?? null)
      .filter((format) => supportsMode(user, format.mode)).map((format) => {
        const key = format.mode === "ONLINE" ? "online" : format.setting === "OUTDOOR" ? "outdoors" : "indoors";
        return { interest, format, score: format.score + (interest.favorite ? 20 : 0) + (context[key] ?? 0) };
      }));
    choices.sort((a, b) => b.score - a.score || a.interest.key.localeCompare(b.interest.key));
    for (const { interest, format } of choices) {
      if ((used.get(user.id)?.size ?? maxNowOffers) >= maxNowOffers) break;
      const key = offerKey(format.mode, interest.key);
      if (used.get(user.id)?.has(key) || (byInterest.get(interest.key)?.length ?? 0) < 2) continue;
      const delay = format.mode === "ONLINE" ? 10 : user.until - now <= 90 * minute ? 10 : 35;
      const start = Math.ceil((now + delay * minute) / (5 * minute)) * 5 * minute;
      const online = format.mode === "ONLINE";
      const slot: NowSlot = { start, end: start + format.minutes * minute, interestId: interest.id, key: interest.key,
        mode: format.mode, city: online ? "" : user.city, area: online ? "" : user.area, setting: format.setting, capacity: format.capacity };
      const invitations = inviteFor(slot, [], [], user);
      if (invitations.length >= 2 && invitations[0] === user.id) add(slot, invitations);
    }
  }
  return result;
}
