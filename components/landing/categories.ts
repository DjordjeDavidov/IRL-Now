import { Clapperboard, Flag, Gamepad2, Mic, Utensils } from "lucide-react";
import { BasketballIcon } from "./basketball-icon";

export const categories = [
  { id: "gaming", label: "Gaming", icon: Gamepad2, title: "Friday LAN night", place: "Vračar · Gaming café", time: "Friday · 19:00", detail: "A few friendly rounds, spare controllers, and room for newcomers." },
  { id: "movies", label: "Movies", icon: Clapperboard, title: "Late cinema club", place: "Dorćol · Independent cinema", time: "Saturday · 20:30", detail: "Catch an evening screening and trade favorite scenes afterward." },
  { id: "basketball", label: "Basketball", icon: BasketballIcon, title: "Pickup basketball", place: "Tašmajdan · Outdoor courts", time: "Saturday · 18:30", detail: "An open half-court game. Bring water and jump in when you arrive." },
  { id: "karting", label: "Karting", icon: Flag, title: "Karting at Ada", place: "Ada · Indoor track", time: "Saturday · 20:00", detail: "A few laps with a small group, followed by something to eat." },
  { id: "music", label: "Live music", icon: Mic, title: "Small stage, big night", place: "Savamala · Music venue", time: "Saturday · 21:00", detail: "Meet before the first set and discover a new favorite local band." },
  { id: "food", label: "Food", icon: Utensils, title: "Noodles and new faces", place: "Stari Grad · Noodle bar", time: "Sunday · 18:00", detail: "A shared table, a few dishes for the group, and an easy Sunday catch-up." },
] as const;

export function categoryImage(id: (typeof categories)[number]["id"]) {
  return `/landing/${id}.webp`;
}
