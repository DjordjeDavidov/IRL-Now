import { categoryImage } from "./categories";

export const sushiPhoto = "/landing/sushi.webp";
const minaPhoto = "/landing/portrait-b.webp";
const lukaPhoto = "/landing/luka.webp";

export const alexPreview = {
  title: "Alex",
  image: "/landing/alex.webp",
  location: "Belgrade",
  match: 92,
  interests: ["Horror movies", "Photography", "Hiking"],
  bio: "Always up for a horror movie marathon, finding new coffee spots or getting out of the city for a weekend hike. Currently trying to get better at photography.",
} as const;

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
    query: "Horror movies on Saturday",
    terms: /\b(horror|cinema|movies?|screening|film)\b/i,
    results: [
      { kind: "Plan", title: "Late horror screening", image: categoryImage("movies"), summary: "Saturday · 20:30", secondary: "Dorćol · Independent cinema", detail: "Watch two short horror films and stick around to talk about them afterward." },
      { kind: "Person", title: alexPreview.title, image: alexPreview.image, summary: "Shared interests", interests: ["Horror movies", "Coffee"], match: alexPreview.match, detail: "Alex will happily compare movie recommendations over coffee." },
      { kind: "Community", title: "Belgrade Film Club", image: categoryImage("movies"), summary: "Independent film · Screenings", detail: "A local group that meets for repertory cinema, short films and discussions." },
    ],
  },
  {
    query: "Weekend hike with photo stops",
    terms: /\b(hike|hikes|hiking|photo|photos|photography|trail|weekend trip)\b/i,
    results: [
      { kind: "Plan", title: "Weekend photo hike", image: categoryImage("hiking"), summary: "Saturday · 10:00", secondary: "Avala · Trail entrance", detail: "Take an easy group hike with breaks for photos. A phone camera is enough." },
      { kind: "Person", title: alexPreview.title, image: alexPreview.image, summary: "Shared interests", interests: ["Hiking", "Photography"], match: alexPreview.match, detail: "Alex brings a camera on weekend hikes and likes comparing favorite shots afterward." },
      { kind: "Community", title: "Belgrade Photo Walks", image: categoryImage("hiking"), summary: "Photography · Outdoors", detail: "Low-key photo walks on weekends, from neighborhood streets to nearby trails." },
    ],
  },
  {
    query: "Tennis tomorrow",
    terms: /\b(tennis|doubles|racket)\b/i,
    results: [
      { kind: "Plan", title: "Park tennis", image: categoryImage("tennis"), summary: "Tomorrow · 16:30", secondary: "Tašmajdan · Public courts", detail: "Warm up, mix up doubles partners and play short sets at the public courts." },
      { kind: "Person", title: "Luka", image: lukaPhoto, summary: "Shared interests", interests: ["Tennis", "Live music"], match: 88, detail: "Luka is learning doubles and usually has a spare racket." },
      { kind: "Community", title: "Belgrade Social Tennis", image: categoryImage("tennis"), summary: "Tennis · Public courts", detail: "Recreational doubles sessions with short sets and a beginner warm-up." },
    ],
  },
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
    query: "Karting this week",
    terms: /\b(kart(?:ing|s)?|racing|track)\b/i,
    results: [
      { kind: "Plan", title: "Karting at Ada", image: categoryImage("karting"), summary: "Wed 30 Dec · 20:00", secondary: "Ada · Indoor track", detail: "A few laps with a small group, followed by something to eat." },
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
  {
    query: "Language exchange over coffee",
    terms: /\b(languages?|coffee|café|conversation)\b/i,
    results: [
      { kind: "Plan", title: "Coffee & conversation", image: categoryImage("language"), summary: "Sunday · 11:00", secondary: "Dorćol · Coffee shop", detail: "Pick a table and practice a language over coffee with the group." },
      { kind: "Person", title: alexPreview.title, image: alexPreview.image, summary: "Shared interests", interests: ["Coffee", "Photography"], match: 87, detail: "Alex likes finding independent coffee shops and taking photos of the neighborhood." },
      { kind: "Community", title: "Belgrade Language Exchange", image: categoryImage("language"), summary: "Language exchange · Coffee", detail: "A Sunday meetup for practicing languages and meeting people new to the city." },
    ],
  },
] satisfies { query: string; terms: RegExp; results: PreviewResult[] }[];

export type MapCategory = "Gaming" | "Food" | "Sports" | "Movies" | "Outdoors" | "Culture";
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
  { id: "tennis", marker: "Tennis", title: "Park tennis", category: "Sports", image: categoryImage("tennis"), venue: "Tašmajdan · Public courts", detail: "A casual doubles session with short sets and a warm-up for beginners.", x: 78, y: 34, dates: [{ day: 0, label: "Sat 26 Dec · 16:30" }, { day: 1, label: "Sun 27 Dec · 16:30" }] },
  { id: "sushi", marker: "Sushi", title: "Sushi & karaoke", category: "Food", image: sushiPhoto, venue: "Stari Grad · Belgrade", detail: "Start at the sushi bar and head to karaoke together.", x: 24, y: 44, dates: [{ day: 0, label: "Sat 26 Dec · 20:00" }] },
  { id: "cinema", marker: "Horror films", title: "Late horror screening", category: "Movies", image: categoryImage("movies"), venue: "Dorćol · Independent cinema", detail: "Watch two short horror films and trade favorite scenes afterward.", x: 19, y: 66, dates: [{ day: 0, label: "Sat 26 Dec · 20:30" }] },
  { id: "photo", marker: "Photo walk", title: "Riverside photo walk", category: "Outdoors", image: categoryImage("hiking"), venue: "Sava promenade · Belgrade", detail: "Meet up for a riverside walk with stops for skyline photos.", x: 66, y: 71, dates: [{ day: 0, label: "Sat 26 Dec · 15:00" }] },
  { id: "language", marker: "Language café", title: "Coffee & conversation", category: "Culture", image: categoryImage("language"), venue: "Dorćol · Coffee shop", detail: "Pick a table and practice a language over coffee with the group.", x: 39, y: 28, dates: [{ day: 1, label: "Sun 27 Dec · 11:00" }] },
  { id: "gaming", marker: "Gaming", title: "LAN meetup", category: "Gaming", image: categoryImage("gaming"), venue: "Vračar · Gaming café", detail: "Start with a few co-op rounds. There are spare controllers.", x: 75, y: 63, dates: [{ day: 1, label: "Sun 27 Dec · 19:00" }, { day: 5, label: "Thu 31 Dec · 18:00" }] },
  { id: "karting", marker: "Karting", title: "Karting at Ada", category: "Sports", image: categoryImage("karting"), venue: "Ada · Indoor track", detail: "Meet by the indoor track for a few friendly heats.", x: 33, y: 58, dates: [{ day: 4, label: "Wed 30 Dec · 20:00" }] },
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
    { title: "Board game café", category: "Culture", day: 0 },
    { title: "Saturday matinee", category: "Movies", day: 0 },
    { title: "Promenade ride", category: "Outdoors", day: 0 },
    { title: "Gallery opening", category: "Culture", day: 1 },
  ] },
  { name: "Savski Venac", x: 43, y: 75, moments: [
    { title: "Courtside warmup", category: "Sports", day: 0 },
    { title: "Tacos by the river", category: "Food", day: 0 },
    { title: "Late screening", category: "Movies", day: 0 },
    { title: "Riverside interval run", category: "Sports", day: 0 },
    { title: "Record shop browsing", category: "Culture", day: 0 },
    { title: "Bakery stop", category: "Food", day: 0 },
    { title: "Sunday food crawl", category: "Food", day: 1 },
  ] },
  { name: "Vračar", x: 77, y: 54, moments: [
    { title: "Quick free throws", category: "Sports", day: 0 },
    { title: "Indie film discussion", category: "Movies", day: 0 },
    { title: "Market lunch", category: "Food", day: 0 },
    { title: "Bowling meetup", category: "Sports", day: 1 },
  ] },
];

export function matchesMapPeriod(day: number, period: MapPeriod) {
  if (period === "Today") return day === 0;
  if (period === "Tomorrow") return day === 1;
  return day >= 0 && day < 7;
}
