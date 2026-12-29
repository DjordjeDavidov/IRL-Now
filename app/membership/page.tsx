import { randomUUID } from "node:crypto";
import Link from "next/link";
import { PlanHeading, PlanShell } from "@/components/plans/plan-shell";
import { PersonalizationControls, SandboxMembership, SavedSearchControl } from "@/components/monetization/membership-controls";
import buttons from "@/components/plans/plans.module.css";
import styles from "@/components/monetization/commerce.module.css";
import { aiMonthlySearches } from "@/server/ai-usage";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { getMembership, maybeGrantLaunchGift } from "@/server/membership";
import { monetizationConfig } from "@/server/monetization-config";
import { hasMonetization } from "@/server/monetization-schema";
import { discoveryPreferences } from "@/server/personalization";
import { savedSearches, savedSearchUrl } from "@/server/saved-searches";

export const metadata = { title: "Membership | IRL Now" };

export default async function MembershipPage() {
  const account = await getCurrentUserOrRedirect();
  const ready = await hasMonetization();
  await maybeGrantLaunchGift(account.id).catch(() => null);
  const [membership, searches, preferences, used] = await Promise.all([
    getMembership(account.id), savedSearches(account.id), discoveryPreferences(account.id), aiMonthlySearches(account.id),
  ]);
  const allowance = membership.premium ? monetizationConfig.ai.premium : monetizationConfig.ai.free;
  const price = (currency: "RSD" | "EUR") => new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(monetizationConfig.prices[currency] / 100);
  return <PlanShell viewer={account}><div className={styles.page}>
    <PlanHeading title="Membership" back="/settings" />
    <section className={styles.panel}>
      <h2>{membership.tier}</h2>
      <p>{membership.state}{membership.endsAt && ` · through ${membership.endsAt.toLocaleDateString("en-GB", { timeZone: "UTC" })} (UTC)`}</p>
      {membership.giftDaysLeft !== null && <p>{membership.giftDaysLeft} {membership.giftDaysLeft === 1 ? "day" : "days"} of gifted Premium remaining.</p>}
      {used === null ? <p role="status">AI usage is unavailable.</p> : <p>{Math.max(0, allowance - used)} of {allowance} AI searches remaining this month.</p>}
      <Link href="/explore" className={buttons.textButton}>Browse Discover</Link>
    </section>
    <div className={styles.grid}>
      <section className={styles.panel}><h2>Free</h2>
        <p>Discover, Map, Plans, Communities, profiles, chat, IRL Now, Smart Invites, Posts and Moments.</p>
        <p>{monetizationConfig.ai.free} AI searches each month.</p>
      </section>
      <section className={styles.panel}><h2>Premium</h2>
        <p>{monetizationConfig.ai.premium} AI searches per month, no sponsored content, saved searches and optional matching plan alerts.</p>
        <p className={styles.muted}>Provisional sandbox examples per month · {price("RSD")} or {price("EUR")}. No payment is collected.</p>
      </section>
    </div>
    {ready && <>
      <section className={styles.panel}><h2>Personalization</h2><PersonalizationControls initial={preferences} /></section>
      <section className={styles.panel}><h2>Saved searches</h2>
        {!searches.length && <p className={styles.muted}>No saved searches. Premium members can save filters from Discover.</p>}
        {searches.map((search) => <div key={search.id} className={styles.metric}>
          <Link className={buttons.textButton} href={savedSearchUrl(search)}>{search.query || "Plans"}{search.city && ` · ${search.city}`}{search.category && ` · ${search.category}`}</Link>
          <small>{search.alerts ? membership.premium ? "Alerts on" : "Alerts paused while on Free" : "Alerts off"}</small>
          <SavedSearchControl searchId={search.id} />
        </div>)}
      </section>
      {monetizationConfig.checkout && <section className={styles.panel}><h2>Sandbox membership events</h2>
        <SandboxMembership eventId={randomUUID()} /></section>}
    </>}
  </div></PlanShell>;
}
