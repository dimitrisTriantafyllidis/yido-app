"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { ImpersonationBanner } from "./impersonation-banner";

type Tab = { href: string; label: string; exact?: boolean };

/** Tabs for one event; on the events list the bar shows the account's own pages. */
function tabsFor(pathname: string): Tab[] {
  const match = pathname.match(/^\/dashboard\/events\/([^/]+)/);
  if (!match) {
    return [
      { href: "/dashboard", label: "Οι εκδηλώσεις μου", exact: true },
      { href: "/help", label: "Βοήθεια" },
    ];
  }
  const base = `/dashboard/events/${match[1]}`;
  return [
    { href: base, label: "Επισκόπηση", exact: true },
    { href: `${base}/editor`, label: "Πρόσκληση" },
    { href: `${base}/guests`, label: "Καλεσμένοι" },
    { href: `${base}/rsvps`, label: "Απαντήσεις" },
    { href: `${base}/seating`, label: "Τραπέζια" },
    { href: `${base}/pricing`, label: "Πακέτο" },
  ];
}

/**
 * Customer portal frame: a deep burgundy bar with the YIDO mark, the tabs and the account.
 * On phones the tabs sit on their own row and scroll sideways. The bar height is exposed as
 * --portal-bar so full-height screens (the editor) can size themselves under it.
 */
export function PortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const tabs = tabsFor(pathname);
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(" ");

  return (
    <div className="portal flex min-h-dvh flex-col bg-paper text-ink">
      <header className="on-dark bg-burgundy-deep text-on-dark">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-10 px-4 sm:px-6 lg:h-14 lg:flex-nowrap lg:px-12">
          <Link
            href="/dashboard"
            aria-label="YIDO, οι εκδηλώσεις μου"
            className="font-atelier flex h-14 items-center text-[26px] font-medium leading-none text-gold"
          >
            YIDO
          </Link>

          <div className="ml-auto flex items-center gap-4 text-sm lg:order-last">
            {fullName ? <span className="hidden sm:inline">{fullName}</span> : null}
            {user?.isSystemAdmin ? (
              <Link href="/admin" className="underline decoration-on-dark/40 underline-offset-4 hover:text-white">
                Διαχείριση
              </Link>
            ) : null}
            <button type="button" onClick={() => logout()} className="min-h-11 hover:text-white">
              Αποσύνδεση
            </button>
          </div>

          <nav
            aria-label="Κύριο μενού"
            className="no-scrollbar -mx-4 flex h-12 w-[calc(100%+2rem)] items-stretch gap-6 overflow-x-auto px-4 sm:-mx-6 sm:w-[calc(100%+3rem)] sm:px-6 lg:mx-0 lg:h-14 lg:w-auto lg:flex-1 lg:px-0"
          >
            {tabs.map((tab) => {
              const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex shrink-0 items-center border-b-2 pt-0.5 text-[15px] whitespace-nowrap transition-colors ${
                    active ? "border-gold text-white" : "border-transparent hover:text-white"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>
      <ImpersonationBanner />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
