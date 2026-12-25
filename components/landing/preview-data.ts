import { categoryImage } from "./categories";

export const sushiPhoto = "/landing/sushi.webp";
export const minaPhoto = "/landing/portrait-b.webp";
const lukaPhoto = "/landing/luka.webp";

export type PreviewKind = "Plan" | "Person" | "Community";

export type PreviewResult = {
  kind: PreviewKind;
  title: string;
  image: string;
  summary: string;
  secondary?: string;
  interests?: readonly string[];
  match?: number;
  detail: string;
};

export const exampleSearch = "Anyone up for sushi and karaoke tonight?";

export const searchExamples = [
  {
    query: exampleSearch,
    terms: /\b(sushi|karaoke|food|dinner|music)\b/i,
    results: [
      { kind: "Plan", title: "Sushi & karaoke", image: sushiPhoto, summary: "Tonight · 20:00", secondary: "Belgrade", detail: "Meet for sushi in Stari Grad, then take turns picking songs at a nearby karaoke bar." },
      { kind: "Person", title: "Luka", image: lukaPhoto, summary: "Shared interests", interests: ["Sushi", "Karaoke"], match: 92, detail: "Luka likes small dinners and an enthusiastic karaoke group." },
      { kind: "Community", title: "Belgrade After Hours", image: categoryImage("music"), summary: "Food · Live music", detail: "A group for finding a table, a gig or somewhere to sing after work." },
    ],
  },
  {
    query: "Karting this weekend",
    terms: /\b(kart(?:ing|s)?|racing|track)\b/i,
    results: [
      { kind: "Plan", title: "Karting night", image: categoryImage("karting"), summary: "Sat 26 Dec · 18:30", secondary: "Kartingland · Ada Huja", detail: "A few friendly laps with time between heats to meet the group." },
      { kind: "Person", title: "Mina", image: minaPhoto, summary: "Shared interests", interests: ["Karting", "Gaming"], match: 92, detail: "Mina is happiest at an arcade or an indoor karting track." },
      { kind: "Community", title: "Belgrade Track Club", image: categoryImage("karting"), summary: "Karting · Sim racing", detail: "Local drivers who organize beginner-friendly karting and sim races." },
    ],
  },
  {
    query: "Find gaming friends",
    terms: /\b(gaming|gamer[s]?|games|game|lan|valorant)\b/i,
    results: [
      { kind: "Plan", title: "Friday LAN night", image: categoryImage("gaming"), summary: "Friday · 19:00", secondary: "Vračar · Gaming café", detail: "Drop in for casual rounds and co-op games. New players are welcome." },
      { kind: "Person", title: "Mina", image: minaPhoto, summary: "Shared interests", interests: ["Gaming", "Karting"], match: 92, detail: "Mina is looking for co-op teammates for the next LAN night." },
      { kind: "Community", title: "Belgrade Gamers", image: categoryImage("gaming"), summary: "Gaming community", detail: "Local gamers, LAN nights, new releases and real-world meetups." },
    ],
  },
  {
    query: "Basketball tomorrow",
    terms: /\b(basketball|hoops|pickup|court|sports)\b/i,
    results: [
      { kind: "Plan", title: "Pickup basketball", image: categoryImage("basketball"), summary: "Tomorrow · 18:30", secondary: "Tašmajdan · Outdoor courts", detail: "Join a friendly half-court game, with teams mixed between rounds." },
      { kind: "Person", title: "Luka", image: lukaPhoto, summary: "Shared interests", interests: ["Basketball", "Food"], match: 88, detail: "Luka plays pickup after work and often grabs a bite afterward." },
      { kind: "Community", title: "Belgrade Pickup Hoops", image: categoryImage("basketball"), summary: "Sports · Basketball", detail: "Open neighborhood games for players of all levels." },
    ],
  },
] satisfies { query: string; terms: RegExp; results: PreviewResult[] }[];

export type MapCategory = "Gaming" | "Food" | "Sports" | "Movies";
export type MapPeriod = "Today" | "Tomorrow" | "Next 7 days";

type MapPlan = {
  id: string;
  marker: string;
  title: string;
  category: MapCategory;
  image: string;
  venue: string;
  detail: string;
  x: number;
  y: number;
  dates: { day: number; label: string }[];
};

// Relative filters follow a fictional Saturday, 26 December example schedule.
export const mapPlans: MapPlan[] = [
  { id: "karting", marker: "Kartingland", title: "Karting night", category: "Sports", image: categoryImage("karting"), venue: "Kartingland · Ada Huja", detail: "Meet by the indoor track for a few friendly heats.", x: 78, y: 34, dates: [{ day: 0, label: "Sat 26 Dec · 18:30" }, { day: 4, label: "Wed 30 Dec · 19:00" }] },
  { id: "sushi", marker: "Sushi", title: "Sushi & karaoke", category: "Food", image: sushiPhoto, venue: "Stari Grad · Belgrade", detail: "Start at the sushi bar and head to karaoke together.", x: 24, y: 44, dates: [{ day: 0, label: "Sat 26 Dec · 20:00" }] },
  { id: "cinema", marker: "Cinema", title: "Late cinema club", category: "Movies", image: categoryImage("movies"), venue: "Independent cinema · Dorćol", detail: "Catch an evening screening and stay to talk about your favorite scene.", x: 19, y: 66, dates: [{ day: 0, label: "Sat 26 Dec · 20:30" }, { day: 1, label: "Sun 27 Dec · 20:30" }] },
  { id: "basketball", marker: "Basketball", title: "Pickup basketball", category: "Sports", image: categoryImage("basketball"), venue: "Outdoor courts · Tašmajdan", detail: "Join a friendly half-court game and mix up the teams between rounds.", x: 68, y: 72, dates: [{ day: 0, label: "Sat 26 Dec · 17:00" }, { day: 1, label: "Sun 27 Dec · 18:30" }] },
  { id: "gaming", marker: "Gaming", title: "LAN meetup", category: "Gaming", image: categoryImage("gaming"), venue: "Gaming café · Dorćol", detail: "Start with a few co-op rounds. There are spare controllers.", x: 44, y: 30, dates: [{ day: 1, label: "Sun 27 Dec · 19:00" }, { day: 5, label: "Thu 31 Dec · 18:00" }] },
];

type MapCluster = {
  name: string;
  x: number;
  y: number;
  moments: { title: string; category: MapCategory; day: number }[];
};

export const mapClusters: MapCluster[] = [
  { name: "Dorćol", x: 51, y: 38, moments: [
    { title: "Pre-show ramen", category: "Food", day: 0 },
    { title: "Arcade high score", category: "Gaming", day: 0 },
    { title: "Saturday matinee", category: "Movies", day: 0 },
    { title: "Promenade ride", category: "Sports", day: 0 },
    { title: "Coffee after co-op", category: "Gaming", day: 1 },
  ] },
  { name: "Savski Venac", x: 43, y: 75, moments: [
    { title: "Courtside warmup", category: "Sports", day: 0 },
    { title: "Tacos by the river", category: "Food", day: 0 },
    { title: "Late screening", category: "Movies", day: 0 },
    { title: "Riverside interval run", category: "Sports", day: 0 },
    { title: "Co-op round", category: "Gaming", day: 0 },
    { title: "Bakery stop", category: "Food", day: 0 },
    { title: "Sunday food crawl", category: "Food", day: 1 },
  ] },
  { name: "Vračar", x: 77, y: 54, moments: [
    { title: "Quick free throws", category: "Sports", day: 0 },
    { title: "Indie film discussion", category: "Movies", day: 0 },
    { title: "Market lunch", category: "Food", day: 0 },
    { title: "Console meetup", category: "Gaming", day: 1 },
  ] },
];

export function matchesMapPeriod(day: number, period: MapPeriod) {
  if (period === "Today") return day === 0;
  if (period === "Tomorrow") return day === 1;
  return day >= 0 && day < 7;
}
