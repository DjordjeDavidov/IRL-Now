"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Compass, House, LogOut, Mail, Settings, SquarePlus, UserRound, Users, X } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";
import { ThemeSelect } from "@/components/theme-preference";
import brand from "@/components/landing/landing.module.css";
import { useUnreadNavCounts } from "./use-unread-nav-counts";
import styles from "./application-navigation.module.css";

type Props = {
  viewerId: string;
  composer: ReactNode;
  logoutAction: () => Promise<void>;
};

export function ApplicationNavigation({ viewerId, composer, logoutAction }: Props) {
  const path = usePathname();
  const counts = useUnreadNavCounts(viewerId);
  const profile = useRef<HTMLDialogElement>(null);
  const create = useRef<HTMLDialogElement>(null);
  const profileId = useId();
  const createId = useId();
  const notificationHintId = useId();
  const unreadNotifications = counts?.activityUnreadCount ?? 0;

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
        <button className={styles.control} type="button" aria-label="Create" title="Create" aria-haspopup="dialog" onClick={() => create.current?.showModal()}><SquarePlus aria-hidden="true" /></button>
        {inbox(styles.railInbox)}
        <button className={styles.control} type="button" aria-current={current("/profile")} aria-label="Profile and account menu" aria-describedby={unreadNotifications > 0 ? notificationHintId : undefined} title="Profile" aria-haspopup="dialog" onClick={() => profile.current?.showModal()}>
          <UserRound aria-hidden="true" />
          {unreadNotifications > 0 && <><span className={styles.dot} aria-hidden="true" /><span className="sr-only" id={notificationHintId}>{unreadNotifications} unread notifications</span></>}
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
          </Link>
          <Link href="/settings" onClick={() => profile.current?.close()}><Settings aria-hidden="true" /> Settings</Link>
          <ThemeSelect />
          <form action={logoutAction}><button type="submit"><LogOut aria-hidden="true" /> Log out</button></form>
        </div>
      </dialog>
      <dialog className={`${styles.dialog} ${styles.composer}`} ref={create} aria-labelledby={createId}>
        <div className={styles.dialogHeading}>
          <h2 id={createId}>Create</h2>
          <form method="dialog"><button className={styles.control} aria-label="Close composer"><X aria-hidden="true" /></button></form>
        </div>
        {composer}
      </dialog>
    </>
  );
}
