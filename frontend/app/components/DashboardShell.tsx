"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon, { type IconName } from "@/app/components/Icon";
import MandalaMark from "@/app/components/MandalaMark";
import { Button, IconButton, Progress, cx } from "@/app/components/ui";

const NAV_ITEMS: Array<{ href: string; label: string; icon: IconName; description: string }> = [
  { href: "/journal", label: "Journal", icon: "journal", description: "Entries and readings" },
  { href: "/map", label: "Symbol map", icon: "map", description: "Living topology" },
  { href: "/chat", label: "Inner Voice", icon: "message", description: "Longitudinal dialogue" },
];

function ArchiveIndex({
  pathname,
  email,
  entryCount,
  chatUnlocked,
  signOut,
  onNavigate,
}: {
  pathname: string;
  email: string;
  entryCount: number;
  chatUnlocked: boolean;
  signOut: () => Promise<void>;
  onNavigate?: () => void;
}) {
  return (
    <div className="archive-index">
      <Link href="/journal" className="wordmark archive-index__brand" onClick={onNavigate}>
        <MandalaMark compact />
        <span><strong>Unconscious</strong><small>Mapper</small></span>
      </Link>

      <div className="archive-index__label mono">Archive index</div>
      <nav className="archive-nav" aria-label="Archive">
        {NAV_ITEMS.map((item, index) => {
          const active = pathname === item.href || (item.href === "/journal" && pathname.startsWith("/journal/"));
          return (
            <Link
              key={item.href}
              className={cx("archive-nav__link", active && "archive-nav__link--active")}
              href={item.href}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
            >
              <span className="archive-nav__number mono">{String(index + 1).padStart(2, "0")}</span>
              <Icon name={item.icon} />
              <span className="archive-nav__copy"><strong>{item.label}</strong><small>{item.description}</small></span>
              {item.href === "/chat" && !chatUnlocked ? <Icon name="lock" size={15} /> : null}
            </Link>
          );
        })}
      </nav>

      <div className="archive-index__spacer" />

      {!chatUnlocked ? (
        <section className="archive-index__progress" aria-labelledby="unlock-progress-label">
          <div className="archive-index__label mono" id="unlock-progress-label">Inner Voice threshold</div>
          <Progress label="Entries recorded" value={entryCount} max={7} />
          <p>Seven entries across seven days unlock the longitudinal view.</p>
        </section>
      ) : null}

      <footer className="archive-account">
        <div className="archive-account__identity">
          <span className="archive-account__avatar" aria-hidden="true">{email.slice(0, 1).toUpperCase()}</span>
          <span><small>Signed in as</small><strong title={email}>{email}</strong></span>
        </div>
        <form action={signOut} noValidate>
          <Button type="submit" emphasis="quiet" size="sm" icon="logout" className="archive-account__signout">Sign out</Button>
        </form>
      </footer>
    </div>
  );
}

export default function DashboardShell({
  children,
  email,
  entryCount,
  chatUnlocked,
  signOut,
}: {
  children: React.ReactNode;
  email: string;
  entryCount: number;
  chatUnlocked: boolean;
  signOut: () => Promise<void>;
}) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!drawerOpen) return;
    const drawer = drawerRef.current;
    if (!drawer) return;
    const trigger = menuButtonRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () => Array.from(drawer.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input:not([disabled])"));
    focusable()[0]?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setDrawerOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      trigger?.focus();
    };
  }, [drawerOpen]);

  return (
    <div className="app-shell">
      <aside className="app-shell__sidebar">
        <ArchiveIndex pathname={pathname} email={email} entryCount={entryCount} chatUnlocked={chatUnlocked} signOut={signOut} />
      </aside>

      <header className="mobile-header">
        <Link href="/journal" className="wordmark" aria-label="Unconscious Mapper journal">
          <MandalaMark compact />
          <span><strong>Unconscious</strong><small>Mapper</small></span>
        </Link>
        <IconButton ref={menuButtonRef} label="Open archive navigation" icon="menu" onClick={() => setDrawerOpen(true)} />
      </header>

      {drawerOpen ? (
        <div className="drawer-layer" role="presentation">
          <button className="drawer-backdrop" type="button" aria-label="Close navigation" onClick={() => setDrawerOpen(false)} />
          <div className="drawer" ref={drawerRef} role="dialog" aria-modal="true" aria-label="Archive navigation">
            <div className="drawer__close"><IconButton label="Close archive navigation" icon="close" onClick={() => setDrawerOpen(false)} /></div>
            <ArchiveIndex pathname={pathname} email={email} entryCount={entryCount} chatUnlocked={chatUnlocked} signOut={signOut} onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      ) : null}

      <main className="app-shell__main" id="main-content">{children}</main>
    </div>
  );
}
