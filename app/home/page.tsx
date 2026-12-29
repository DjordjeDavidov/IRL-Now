import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Fragment, Suspense } from "react";
import { ArrowRight, CalendarDays, Check, ChevronRight, MapPin } from "lucide-react";
import {
  cancelActivityPostAction, createCommentAction, deleteOwnPostAction,
  joinActivityPostAction, logoutAction, toggleLikeAction, toggleSaveAction,
  updateActivityPostAction, voteOnPollAction,
} from "@/actions/feed";
import { ApplicationNavigation } from "@/components/application-navigation/application-navigation";
import { HomeAvatar, HomeThumbnail } from "@/components/home/home-media";
import { HomePlaceholder } from "@/components/home/home-placeholder";
import { PostCard } from "@/components/post-card";
import brand from "@/components/landing/landing.module.css";
import styles from "@/components/home/home.module.css";
import { OrganicMeasurement, SponsoredCard } from "@/components/monetization/measurement";
import { InterestSuggestion, WelcomeGift } from "@/components/monetization/membership-controls";
import { analyticsTicket } from "@/server/business-analytics";
import { maybeGrantLaunchGift } from "@/server/membership";
import { monetizationConfig } from "@/server/monetization-config";
import { learnedInterests } from "@/server/personalization";
import { feedPromotions } from "@/server/promotions";
import { HomeAvailability } from "@/components/now/home-availability";
import { BusinessUpdateCard } from "@/components/business/business-update-card";
import { homeBusinessUpdates } from "@/server/business-updates";
import { MatchBadge } from "@/components/match-badge";
import { getConnectionStates } from "@/server/connections";
import { formatHomeActivityTime, parseHomeFeedTab, type HomeFeedTab } from "@/lib/home-feed";
import { mapPostRecordToPost } from "@/lib/post-mappers";
import { formatDistanceToNow } from "@/lib/utils";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { signedInDestination } from "@/server/onboarding";
import { readNowAvailability } from "@/server/now-view";
import {
  getHomeCommunities, getHomeContext, getHomeNearby, getHomePeople, getHomePlans, getHomePosts, type HomeActivity,
} from "@/server/queries";

export const metadata: Metadata = { title: "Home | IRL Now" };

const activityDiscover = "/explore?tab=events";
const myPlansHref = "/my-plans";
type HomeContext = ReturnType<typeof getHomeContext>;

async function loadSection<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch {
    return null;
  }
}

function ActivityMetadata({ activity, now }: { activity: HomeActivity; now: Date }) {
  const location = activity.location_text || activity.city;
  return (
    <span className={styles.itemText}>
      <strong>{activity.title}</strong>
      <span className={styles.meta}><CalendarDays aria-hidden="true" /><time dateTime={activity.start_time.toISOString()}>{formatHomeActivityTime(activity.start_time, now)}</time></span>
      {location && <span className={`${styles.meta} ${styles.venue}`}><MapPin aria-hidden="true" /><span>{location}</span></span>}
    </span>
  );
}

async function Nearby({ context, viewerId, now }: { context: HomeContext; viewerId: string; now: Date }) {
  const data = await loadSection(async () => {
    const viewer = await context;
    return { city: viewer.userCity, activities: await getHomeNearby(viewerId, viewer, now) };
  });

  return (
    <section aria-labelledby="home-nearby">
      <div className={styles.heading}>
        <h2 id="home-nearby">Happening near you</h2>
        <Link href={activityDiscover}>See all <ArrowRight aria-hidden="true" /></Link>
      </div>
      {data === null ? <p className={styles.empty}>Nearby activities could not load. Refresh to try again.</p>
        : !data.city?.trim() ? <p className={styles.empty}>Add your city in <Link href="/settings">Settings</Link> to see nearby activities.</p>
        : data.activities.length === 0 ? <p className={styles.empty}>No upcoming activities in {data.city} yet.</p>
        : <ul className={styles.nearbyTrack} aria-label="Nearby activities">
            {data.activities.map((activity) => (
              <li key={activity.id}>
                <Link className={styles.nearbyCard} href={`/activity/${activity.id}`}>
                  <HomeThumbnail url={activity.image_url} category={activity.activity_categories?.name} />
                  <ActivityMetadata activity={activity} now={now} />
                </Link>
              </li>
            ))}
          </ul>}
    </section>
  );
}

async function Plans({ data, viewerId, now }: { data: Promise<HomeActivity[] | null>; viewerId: string; now: Date }) {
  const plans = await data;
  const activity = plans?.[0];
  return (
    <section className={styles.panel} aria-label="Your plans">
      <div className={styles.heading}>
        <h2><span className={styles.desktopLabel}>Your plans</span><span className={styles.compactLabel}>Your next plan</span></h2>
        <Link href={myPlansHref}>My plans <ChevronRight aria-hidden="true" /></Link>
      </div>
      {plans === null ? <p className={styles.empty}>Your plans could not load. Refresh to try again.</p>
        : activity ? (
          <Link className={styles.planRow} href={`/activity/${activity.id}`}>
            <HomeThumbnail url={activity.image_url} category={activity.activity_categories?.name} />
            <ActivityMetadata activity={activity} now={now} />
            <span className={styles.status}><Check aria-hidden="true" />{activity.creator_id === viewerId ? "Hosting" : "You joined"}</span>
          </Link>
        ) : <p className={styles.empty}>No upcoming plans. <Link href={activityDiscover}>Find an activity</Link></p>}
    </section>
  );
}

async function People({ context, viewerId }: { context: HomeContext; viewerId: string }) {
  const people = await loadSection(async () => getHomePeople(viewerId, await context));
  const states = people ? await loadSection(() => getConnectionStates(viewerId, people.map(({ id }) => id))) : null;
  return (
    <section className={styles.panel} aria-labelledby="home-people">
      <div className={styles.heading}><h2 id="home-people">People to meet</h2><Link href="/explore?tab=people" aria-label="Discover people" title="Discover people"><ChevronRight aria-hidden="true" /></Link></div>
      {people === null ? <p className={styles.empty}>People suggestions could not load. Refresh to try again.</p>
        : people.length === 0 ? <p className={styles.empty}>No people suggestions yet.</p>
        : <ul className={styles.panelList}>{people.map((person) => {
            const name = person.profiles?.full_name || person.username;
            return (
              <li key={person.id}>
                <Link className={styles.recommendation} href={`/profile/${person.username}`}>
                  <HomeAvatar name={name} url={person.profiles?.avatar_url} />
                  <span className={styles.itemText}>
                    <strong>{name}</strong>
                    <span className={styles.matchLine}>
                      <MatchBadge score={person.matchScore} compact />
                      {states?.get(person.id) === "connected" && <span> · Connected</span>}
                      {states?.get(person.id) === "sent" && <span> · Request pending</span>}
                      {states?.get(person.id) === "received" && <span> · Request received</span>}
                      {person.sharedInterests.length > 0 && <span aria-label="Shared interests"> · {person.sharedInterests.slice(0, 2).join(" · ")}</span>}
                    </span>
                  </span>
                  <ArrowRight className={styles.rowArrow} aria-hidden="true" />
                </Link>
              </li>
            );
          })}</ul>}
    </section>
  );
}

async function Communities({ context, viewerId }: { context: HomeContext; viewerId: string }) {
  const communities = await loadSection(async () => getHomeCommunities(viewerId, await context));
  return (
    <section className={styles.panel} aria-labelledby="home-communities">
      <div className={styles.heading}><h2 id="home-communities">Communities for you</h2><Link href="/communities" aria-label="Browse communities" title="Browse communities"><ChevronRight aria-hidden="true" /></Link></div>
      {communities === null ? <p className={styles.empty}>Community suggestions could not load. Refresh to try again.</p>
        : communities.length === 0 ? <p className={styles.empty}>No community suggestions yet.</p>
        : <ul className={styles.panelList}>{communities.map((community) => (
            <li key={community.id}>
              <Link className={styles.recommendation} href={`/communities/${community.slug}`}>
                <HomeThumbnail url={community.icon_url || community.cover_url} community />
                <span className={styles.itemText}><strong>{community.name}</strong><span className={styles.meta}>{community._count.community_members.toLocaleString("en")} {community._count.community_members === 1 ? "member" : "members"}</span></span>
                <ArrowRight className={styles.rowArrow} aria-hidden="true" />
              </Link>
            </li>
          ))}</ul>}
    </section>
  );
}

async function Feed({ viewerId, tab, city }: { viewerId: string; tab: HomeFeedTab; city: string | null }) {
  const [records, updates] = await Promise.all([
    loadSection(() => getHomePosts(viewerId, tab)), loadSection(() => homeBusinessUpdates(viewerId, tab, city)),
  ]);
  if (!records) return <p className={styles.empty}>The feed could not load. Refresh to try again.</p>;
  if (records.length === 0 && !updates?.length) {
    return (
      <div className={styles.empty}>
        <p>{tab === "following" ? "There are no posts from people you follow yet." : "There are no posts to show yet."}</p>
        <Link href="/explore?tab=people">Discover people</Link>
      </div>
    );
  }
  const feed = [
    ...records.map((record) => ({ kind: "post" as const, entry: mapPostRecordToPost(record, viewerId), time: record.created_at })),
    ...(updates ?? []).map((entry) => ({ kind: "business" as const, entry, time: entry.created_at })),
  ].sort((a, b) => b.time.getTime() - a.time.getTime()).slice(0, 20);
  const offers = tab === "for-you" ? await loadSection(() => feedPromotions(viewerId, feed.length)) : null;
  const spacing = monetizationConfig.promotion.organicSpacing;
  return feed.map((item, index) => {
    const after = index + 1;
    const offer = after % spacing === 0 ? offers?.[after / spacing - 1] : undefined;
    return <Fragment key={`${item.kind}:${item.entry.id}`}>
      {item.kind === "business" ? <BusinessUpdateCard update={item.entry} viewerId={viewerId} /> :
        <PostCard post={item.entry} homePublicationTime={formatDistanceToNow(item.time)}
          action={toggleLikeAction} saveAction={toggleSaveAction} commentAction={createCommentAction}
          voteAction={voteOnPollAction} joinAction={joinActivityPostAction} cancelAction={cancelActivityPostAction}
          deleteAction={deleteOwnPostAction} updateAction={updateActivityPostAction} />}
      {offer && <SponsoredCard offer={offer} />}
    </Fragment>;
  });
}

async function LearnedSuggestion({ viewer }: { viewer: string }) {
  const interests = await loadSection(() => learnedInterests(viewer, "organic"));
  const interest = interests?.[0];
  return interest ? <InterestSuggestion key={interest.id} interest={{ id: interest.id, name: interest.name }} /> : null;
}

export default async function HomePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [viewer, params] = await Promise.all([getCurrentUserOrRedirect(), searchParams]);
  if (!viewer.profile?.full_name) redirect(await signedInDestination(viewer.id, null));

  const tab = parseHomeFeedTab(params.tab);
  const welcome = await loadSection(() => maybeGrantLaunchGift(viewer.id));
  const activeTicket = analyticsTicket(viewer.id, viewer.id, "active");
  const now = new Date();
  const context = getHomeContext(viewer.id);
  const plans = loadSection(() => getHomePlans(viewer.id, now));
  const planPanel = (
    <Suspense fallback={<HomePlaceholder label="Loading your plans" />}>
      <Plans data={plans} viewerId={viewer.id} now={now} />
    </Suspense>
  );

  return (
    <div className={brand.surface}>
      <div className={styles.layout}>
        <ApplicationNavigation viewerId={viewer.id} logoutAction={logoutAction} />
        <main id="home-feed" className={styles.main}>
          <h1 className="sr-only">Home</h1>
          {welcome && <WelcomeGift {...welcome} />}
          {activeTicket && <OrganicMeasurement ticket={activeTicket} kind="active"><span className="block h-px" aria-hidden="true" /></OrganicMeasurement>}
          <div className={styles.feedToolbar}>
            <nav className={styles.tabs} aria-label="Home feed">
              <Link href="/home" aria-current={tab === "for-you" ? "page" : undefined} scroll={false}>For you</Link>
              <Link href="/home?tab=following" aria-current={tab === "following" ? "page" : undefined} scroll={false}>Following</Link>
            </nav>
            <Suspense><AvailabilityEntry viewer={viewer.id} profileCity={viewer.profile.city} /></Suspense>
          </div>
          <div className={styles.compactPlans}>{planPanel}</div>
          <Suspense fallback={<HomePlaceholder label="Loading nearby activities" />}>
            <Nearby context={context} viewerId={viewer.id} now={now} />
          </Suspense>
          {tab === "for-you" && <Suspense><LearnedSuggestion viewer={viewer.id} /></Suspense>}
          <section aria-label={tab === "following" ? "Posts from people you follow" : "Posts for you"} className={styles.feed}>
            <Suspense key={tab} fallback={<HomePlaceholder label="Loading posts" large />}>
              <Feed tab={tab} viewerId={viewer.id} city={viewer.profile.city} />
            </Suspense>
          </section>
        </main>
        <aside className={styles.rail} aria-label="Plans and recommendations">
          {planPanel}
          <Suspense fallback={<HomePlaceholder label="Loading people suggestions" />}>
            <People context={context} viewerId={viewer.id} />
          </Suspense>
          <Suspense fallback={<HomePlaceholder label="Loading community suggestions" />}>
            <Communities context={context} viewerId={viewer.id} />
          </Suspense>
        </aside>
      </div>
    </div>
  );
}

async function AvailabilityEntry({ viewer, profileCity }: { viewer: string; profileCity: string | null }) {
  const data = await loadSection(() => readNowAvailability(viewer));
  return <HomeAvailability data={data ?? { active: false, ready: false, availability: null }} profileCity={profileCity} />;
}
