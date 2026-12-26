"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import styles from "./plans.module.css";

const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function PlanCalendar({ today, planDays }: { today: string; planDays: string[] }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [year, number] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, number - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, number, 0)).getUTCDate();

  function moveMonth(delta: number) {
    const next = new Date(Date.UTC(year, number + delta - 1, 1));
    setMonth(next.toISOString().slice(0, 7));
  }

  return (
    <aside className={`${styles.panel} ${styles.calendar}`} aria-label="Plan calendar">
      <div className={styles.sectionHeading}>
        <h2>Calendar</h2>
        <div className={styles.calendarButtons}>
          <button type="button" className={styles.iconButton} aria-label="Previous month" onClick={() => moveMonth(-1)}><ChevronLeft aria-hidden="true" /></button>
          <button type="button" className={styles.iconButton} aria-label="Next month" onClick={() => moveMonth(1)}><ChevronRight aria-hidden="true" /></button>
        </div>
      </div>
      <strong>{monthLabel.format(first)}</strong>
      <div className={styles.calendarGrid}>
        {days.map((day) => <span className={styles.muted} key={day}>{day}</span>)}
        {Array.from({ length: offset }, (_, index) => <span key={`blank-${index}`} />)}
        {Array.from({ length: count }, (_, index) => {
          const day = index + 1;
          const date = `${month}-${String(day).padStart(2, "0")}`;
          return planDays.includes(date)
            ? <a key={date} href={`#plan-day-${date}`} aria-label={`Plans on ${date}`} aria-current={date === today ? "date" : undefined}>{day}</a>
            : <span key={date} aria-current={date === today ? "date" : undefined}>{day}</span>;
        })}
      </div>
    </aside>
  );
}
