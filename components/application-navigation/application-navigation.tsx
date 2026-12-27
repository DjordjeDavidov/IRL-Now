"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CalendarDays, Compass, House, LogOut, Mail, Settings, SquarePlus, UserRound, Users, X } from "lucide-react";
import { useId, useRef } from "react";
import { ThemeSelect } from "@/components/theme-preference";
import brand from "@/components/landing/landing.module.css";
import { useUnreadNavCounts } from "./use-unread-nav-counts";
import styles from "./application-navigation.module.css";

type Props = {
  viewerId: string;
  logoutAction: () => Promise<void>;
};

export function ApplicationNavigation({ viewerId, logoutAction }: Props) {
  const path = usePathname();
  const counts = useUnreadNavCounts(viewerId);
  const profile = useRef<HTMLDialogElement>(null);
  const profileId = useId();
  const notificationHintId = useId();
  const unreadNotifications = counts?.activityUnreadCount ?? 0;
  const pendingInvitations = counts?.pendingBusinessInviteCount ?? 0;
  const smartInvitations = counts?.pendingSmartInviteCount ?? 0;
  const notificationHint = [
    unreadNotifications ? `${unreadNotifications} unread notifications` : "",
    pendingInvitations ? `${pendingInvitations} pending business invitations` : "",
    smartInvitations ? `${smartInvitations} pending Smart Invites` : "",
  ].filter(Boolean).join(", ");

  function current(href: string) {
    return path === href || path.startsWith(`${href}/`) ? "page" as const : undefined;
  }

  function inbox(extraClass: string) {
    const count = counts?.messagesUnreadCount ?? 0;
    return (
      <Link href="/chats" aria-current={current("/chats")} aria-label={count ? `Inbox, ${count} unread` : "Inbox"} title="Inbox" className={`${styles.control} ${extraClass}`}>
        <Mail aria-hidden="true" />
        {count > 0 && <span className={styles.badge} aria-hidden="true">{count > 99 ? "99+" : count}</span>}
      </Link>
    );
  }

  function wordmark() {
    return <Link className={styles.brand} href="/home" aria-label="IRL Now home"><span className={brand.wordmark} aria-hidden="true" /></Link>;
  }

  return (
    <>
      <header className={styles.header}>{wordmark()}{inbox(styles.headerInbox)}</header>
      <nav className={styles.navigation} aria-label="Application">
        <div className={styles.railBrand}>{wordmark()}</div>
        {([{ href: "/home", label: "Home", Icon: House }, { href: "/explore", label: "Discover", Icon: Compass }, { href: "/communities", label: "Communities", Icon: Users }]).map(({ href, label, Icon }) => (
          <Link className={styles.control} href={href} key={href} aria-current={current(href)} aria-label={label} title={label}><Icon aria-hidden="true" /></Link>
        ))}
        <Link className={styles.control} href={path.startsWith("/profile") ? "/create?from=profile" : path === "/my-plans" ? "/create?from=my-plans" : "/create"} aria-label="Create" title="Create" aria-current={current("/create")}><SquarePlus aria-hidden="true" /></Link>
        {inbox(styles.railInbox)}
        <button className={styles.control} type="button" aria-current={current("/profile")} aria-label="Profile and account menu" aria-describedby={notificationHint ? notificationHintId : undefined} title="Profile" aria-haspopup="dialog" onClick={() => profile.current?.showModal()}>
          <UserRound aria-hidden="true" />
          {notificationHint && <><span className={styles.dot} aria-hidden="true" /><span className="sr-only" id={notificationHintId}>{notificationHint}</span></>}
        </button>
      </nav>
      <dialog className={styles.dialog} ref={profile} aria-labelledby={profileId}>
        <div className={styles.dialogHeading}>
          <h2 id={profileId}>Account</h2>
          <form method="dialog"><button className={styles.control} aria-label="Close account menu"><X aria-hidden="true" /></button></form>
        </div>
        <div className={styles.drawerLinks}>
          <Link href="/profile" onClick={() => profile.current?.close()}><UserRound aria-hidden="true" /> Profile</Link>
          <Link href="/activity" onClick={() => profile.current?.close()}>
            <Bell aria-hidden="true" /> Notifications
            {unreadNotifications > 0 && <span className={styles.drawerCount}>{unreadNotifications} unread</span>}
            {pendingInvitations > 0 && <span className={styles.drawerCount}>{pendingInvitations} pending</span>}
            {smartInvitations > 0 && <span className={styles.drawerCount}>{smartInvitations} Smart Invites</span>}
          </Link>
          <Link href={path.startsWith("/profile") ? "/my-plans?from=profile" : "/my-plans"} onClick={() => profile.current?.close()}><CalendarDays aria-hidden="true" /> My plans</Link>
          <Link href="/settings" onClick={() => profile.current?.close()}><Settings aria-hidden="true" /> Settings</Link>
          <ThemeSelect />
          <form action={logoutAction} data-draft-exit><button type="submit"><LogOut aria-hidden="true" /> Log out</button></form>
        </div>
      </dialog>
    </>
  );
}
