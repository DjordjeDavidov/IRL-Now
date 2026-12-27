import Link from "next/link";
import { redirect } from "next/navigation";
import { signedInDestination } from "@/server/onboarding";
import { MessageCreatorButton } from "@/components/activity/message-creator-button";
import { PlanHeading, PlanShell } from "@/components/plans/plan-shell";
import buttons from "@/components/plans/plans.module.css";
import { ConnectionControls } from "@/components/profile/connection-controls";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import styles from "@/components/profile/profile-sprint.module.css";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { getConnectionHub } from "@/server/connections";

export default async function ConnectionsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const [viewer, params] = await Promise.all([getCurrentUserOrRedirect(), searchParams]);
  if (!viewer.profile?.full_name) redirect(await signedInDestination(viewer.id, null));
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const people = await getConnectionHub(viewer.id, query);
  const matches = people?.filter((person) => !query || `${person.username} ${person.name}`.toLowerCase().includes(query.toLowerCase()));
  const groups = [
    { state: "connected", label: "Connections", empty: "No connections to show." },
    { state: "received", label: "Received requests", empty: "No received requests." },
    { state: "sent", label: "Sent requests", empty: "No sent requests." },
    ...(query ? [{ state: "none", label: "People", empty: "No new people match your search." }] : []),
  ];
  return <PlanShell viewer={viewer}><div className={styles.page}>
    <PlanHeading title="Connections" back="/profile" />
    {matches ? <>
      <form className={styles.search} action="/profile/connections">
        <label><span className="sr-only">Search connections and people</span><input className={styles.input} name="q" type="search" defaultValue={query} maxLength={80} placeholder="Search people by name or username" /></label>
        <button className={buttons.primary} type="submit">Search</button>
      </form>
      {groups.map(({ state, label, empty }) => {
        const rows = matches.filter((person) => person.state === state);
        return <section className={styles.panel} key={state}>
          <h2>{label}</h2>
          {rows.map((person) => <div className={styles.row} key={person.id}>
            <div className={styles.rowName}><ProfileAvatar name={person.name} image={person.avatar} />
              <div>{person.visible ? <Link className={styles.textLink} href={`/profile/${person.username}`}>{person.name}</Link> : <strong>{person.name}</strong>}
                <p className={styles.meta}>{person.city ?? `@${person.username}`}</p></div>
            </div>
            <div className={styles.actions}>
              {state === "connected" && person.visible && <MessageCreatorButton creatorId={person.id} label="Message" className={buttons.secondary} />}
              <ConnectionControls userId={person.id} state={person.state} />
            </div>
          </div>)}
          {!rows.length && <p className={styles.meta}>{empty}</p>}
        </section>;
      })}
    </> : <p className={styles.panel}>Connections require the pending database update.</p>}
  </div></PlanShell>;
}
