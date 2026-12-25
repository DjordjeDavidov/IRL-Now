"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Monitor } from "lucide-react";
import { parseThemePreference, themeCookie, themePreferences, type ThemePreference } from "@/lib/theme";
import styles from "./theme-preference.module.css";

const ThemeContext = createContext<{
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
} | null>(null);

export function ThemeProvider({ initialPreference, children }: { initialPreference: ThemePreference; children: ReactNode }) {
  const [preference, setPreference] = useState(initialPreference);

  function changePreference(next: ThemePreference) {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${themeCookie}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    document.documentElement.dataset.theme = next;
    setPreference(next);
  }

  return <ThemeContext.Provider value={{ preference, setPreference: changePreference }}>{children}</ThemeContext.Provider>;
}

export function ThemeSelect() {
  const theme = useContext(ThemeContext);
  if (!theme) return null;

  return (
    <label className={styles.label}>
      <Monitor size={16} aria-hidden="true" />
      <span>Theme</span>
      <select value={theme.preference} onChange={event => theme.setPreference(parseThemePreference(event.currentTarget.value))}>
        {themePreferences.map(preference => <option value={preference} key={preference}>{preference[0].toUpperCase() + preference.slice(1)}</option>)}
      </select>
    </label>
  );
}
