"use client";

import { useEffect, useState } from "react";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import { maxFriendTags } from "@/lib/social-feed";
import styles from "./moments.module.css";

export type TagPerson = { id: string; username: string; name: string; avatar: string | null };

export function FriendTagPicker({ people, onChange }: { people: TagPerson[]; onChange: (people: TagPerson[]) => void }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ query: string; people?: TagPerson[] }>();
  const query = text.trim().replace(/^@/, "");
  useEffect(() => {
    if (query.length < 2) return;
    const request = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/posts/tag-search?q=${encodeURIComponent(query)}`, { signal: request.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!request.signal.aborted) setResult({ query, people: data.people });
      } catch {
        if (!request.signal.aborted) setResult({ query });
      }
    }, 320);
    return () => { window.clearTimeout(timer); request.abort(); };
  }, [query]);
  const suggestions = result?.query === query ? result.people?.filter((item) => !people.some(({ id }) => item.id === id)) : undefined;
  return <div className={styles.tagPicker}>
    <label>Find a connection<input type="search" maxLength={40} value={text} placeholder="Name or @username" onChange={(event) => setText(event.target.value)} /></label>
    {people.map((person) => <span key={person.id} className={styles.tag}>
      {person.name} <button type="button" aria-label={`Remove ${person.name}`} onClick={() => onChange(people.filter(({ id }) => id !== person.id))}>×</button>
    </span>)}
    {query.length >= 2 && (result?.query !== query ? <p role="status">Searching…</p>
      : suggestions === undefined ? <p role="status">Friend search is unavailable. Change the search to try again.</p>
        : !suggestions.length ? <p role="status">No matching connections.</p>
          : <ul>{suggestions.map((person) => <li key={person.id}><button type="button" disabled={people.length === maxFriendTags}
            onClick={() => { onChange([...people, person]); setText(""); }}>
            <ProfileAvatar name={person.name} image={person.avatar} /><span><strong>{person.name}</strong><small>@{person.username}</small></span>
          </button></li>)}</ul>)}
    <small>Tags are visible within the post’s audience.</small>
  </div>;
}
