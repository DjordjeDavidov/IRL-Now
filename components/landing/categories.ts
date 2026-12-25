import { CircleDot, Clapperboard, Flag, Gamepad2, Languages, Mic, Mountain, Utensils } from "lucide-react";
import { BasketballIcon } from "./basketball-icon";

export const categories = [
  { id: "gaming", label: "Gaming", icon: Gamepad2, title: "Friday LAN night", place: "Vračar · Gaming café", time: "Friday · 19:00", detail: "A few friendly rounds, spare controllers, and room for newcomers." },
  { id: "movies", label: "Horror movies", icon: Clapperboard, title: "Late horror screening", place: "Dorćol · Independent cinema", time: "Saturday · 20:30", detail: "Watch two short horror films at an independent cinema and trade favorite scenes afterward." },
  { id: "basketball", label: "Basketball", icon: BasketballIcon, title: "Pickup basketball", place: "Tašmajdan · Outdoor courts", time: "Saturday · 18:30", detail: "An open half-court game. Bring water and jump in when you arrive." },
  { id: "karting", label: "Karting", icon: Flag, title: "Karting at Ada", place: "Ada · Indoor track", time: "Wednesday · 20:00", detail: "A few laps with a small group, followed by something to eat." },
  { id: "music", label: "Live music", icon: Mic, title: "Small stage, big night", place: "Savamala · Music venue", time: "Saturday · 21:00", detail: "Meet before the first set and discover a new favorite local band." },
  { id: "food", label: "Food", icon: Utensils, title: "Noodles and new faces", place: "Stari Grad · Noodle bar", time: "Sunday · 18:00", detail: "A shared table, a few dishes for the group, and an easy Sunday catch-up." },
  { id: "hiking", label: "Hiking", icon: Mountain, title: "Weekend photo hike", place: "Avala · Trail entrance", time: "Saturday · 10:00", detail: "An easy group hike with breaks for photos. A phone camera is enough." },
  { id: "tennis", label: "Tennis", icon: CircleDot, title: "Park tennis", place: "Tašmajdan · Public courts", time: "Saturday · 16:30", detail: "A casual doubles session with short sets and a warm-up for beginners." },
  { id: "language", label: "Language exchange", icon: Languages, title: "Coffee & conversation", place: "Dorćol · Coffee shop", time: "Sunday · 11:00", detail: "Pick a table, practice a language, and take turns helping each other over coffee." },
] as const;

export const landingCategories = categories.filter(({ id }) => id !== "basketball" && id !== "karting" && id !== "language");

export function categoryImage(id: (typeof categories)[number]["id"]) {
  return `/landing/${id}.webp`;
}
