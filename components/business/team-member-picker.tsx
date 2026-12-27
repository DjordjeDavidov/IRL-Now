"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import fields from "@/components/profile/profile-sprint.module.css";
import styles from "./business-review.module.css";

type Candidate = { username: string; name: string; avatarUrl: string | null };
type Lookup = { query: string; people: Candidate[]; failed?: boolean };

export function TeamMemberPicker({ businessId, disabled }: { businessId: string; disabled?: boolean }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const listId = `${id}-list`;
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [result, setResult] = useState<Lookup>();
  const query = value.trim();
  const username = query.replace(/^@/, "").toLowerCase();
  const validUsername = /^[a-z0-9_]{3,30}$/.test(username);
  const lookup = open && !disabled && username.length >= 2;
  const current = result?.query === query ? result : undefined;
  const people = current?.people ?? [];
  const expanded = lookup && people.length > 0;

  useEffect(() => {
    if (!lookup) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ businessId, q: query });
        const response = await fetch(`/api/business/team-search?${params}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Team search failed.");
        const { people } = await response.json() as { people: Candidate[] };
        if (!controller.signal.aborted) setResult({ query, people });
      } catch {
        if (!controller.signal.aborted) setResult({ query, people: [], failed: true });
      }
    }, 300);
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [businessId, lookup, query]);

  function choose(person: Candidate) {
    input.current?.setCustomValidity("");
    setValue(`@${person.username}`);
    setOpen(false);
    setActive(-1);
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      setActive(-1);
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      if (people.length) {
        const index = event.key === "ArrowDown" ? (active + 1) % people.length : active <= 0 ? people.length - 1 : active - 1;
        setActive(index);
        document.getElementById(`${listId}-${index}`)?.scrollIntoView({ block: "nearest" });
      }
    } else if (event.key === "Enter" && expanded) {
      event.preventDefault();
      choose(people[Math.max(0, active)]);
    }
  }

  return <div className={`${fields.field} ${styles.picker}`} onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setActive(-1); }
  }}>
    <label htmlFor={id}>Find a team member</label>
    <input ref={input} id={id} value={value} className={fields.input} role="combobox" aria-autocomplete="list"
      aria-expanded={expanded} aria-controls={expanded ? listId : undefined} aria-describedby={`${id}-help`}
      aria-activedescendant={expanded && people[active] ? `${listId}-${active}` : undefined}
      required disabled={disabled} autoComplete="off" maxLength={81} placeholder="Display name or @username"
      onFocus={() => setOpen(true)} onKeyDown={keyDown} onChange={(event) => {
        setValue(event.currentTarget.value);
        setResult(undefined);
        setOpen(true);
        setActive(-1);
        const entered = event.currentTarget.value.trim().replace(/^@/, "").toLowerCase();
        event.currentTarget.setCustomValidity(entered && !/^[a-z0-9_]{3,30}$/.test(entered)
          ? "Choose a suggestion or enter an exact username." : "");
      }} />
    <input type="hidden" name="username" value={validUsername ? username : ""} />
    <small id={`${id}-help`} className={fields.meta}>Choose a suggestion or enter an exact @username.</small>
    {lookup && <div className={styles.suggestions}>
      {!people.length && <p className={fields.meta} role="status">{!current ? "Searching…" : current.failed ? "Search is unavailable. You can enter an exact username." : "No visible profiles match this search."}</p>}
      {expanded && <ul id={listId} role="listbox" aria-label="People you can invite">
        {people.map((person, index) => <li key={person.username} id={`${listId}-${index}`} role="option"
          aria-selected={active === index} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(person)}>
          <ProfileAvatar name={person.name} image={person.avatarUrl} />
          <span><strong>{person.name}</strong><small className={fields.meta}>@{person.username}</small></span>
        </li>)}
      </ul>}
    </div>}
  </div>;
}
