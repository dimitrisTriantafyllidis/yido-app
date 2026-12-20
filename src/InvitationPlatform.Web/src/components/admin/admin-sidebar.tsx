"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { DashboardIcon } from "@/components/dashboard/dashboard-icons";

const NAV_ITEMS = [
  { href: "/admin", label: "Dashboard", icon: "home" as const, exact: true },
  { href: "/admin/customers", label: "Πελάτες", icon: "users" as const },
  { href: "/admin/users", label: "Χρήστες", icon: "user" as const },
  { href: "/admin/events", label: "Εκδηλώσεις", icon: "calendar-check" as const },
  { href: "/admin/orders", label: "Παραγγελίες", icon: "credit-card" as const },
  { href: "/admin/templates", label: "Πρότυπα", icon: "palette" as const },
  { href: "/admin/packages", label: "Πακέτα", icon: "package" as const },
  { href: "/admin/kpis", label: "Δείκτες", icon: "bar-chart" as const },
  { href: "/admin/support", label: "Υποστήριξη", icon: "heart" as const },
  { href: "/admin/moderation", label: "Έλεγχος φωτογραφιών", icon: "images" as const },
  { href: "/admin/audit", label: "Αρχείο ενεργειών", icon: "file-text" as const },
  { href: "/admin/waitlist", label: "Λίστα αναμονής", icon: "link" as const },
  { href: "/admin/gdpr", label: "Αιτήματα GDPR", icon: "settings" as const },
] as const;

export function AdminSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const displayName =
    user?.firstName && user?.lastName
      ? `${user.firstName} ${user.lastName}`
      : user?.email ?? "Admin";
  const initials = `${user?.firstName?.charAt(0) ?? ""}${user?.lastName?.charAt(0) ?? ""}` || "A";

  return (
    <aside className="on-dark flex h-full w-[240px] shrink-0 flex-col justify-between overflow-y-auto bg-burgundy-deep px-3 py-6">
      <div className="flex flex-col gap-6">
        <Link href="/admin" className="font-atelier px-3 text-[26px] font-medium leading-none text-gold">
          YIDO Admin
        </Link>

        <nav aria-label="Διαχείριση" className="flex flex-col gap-0.5">
          {NAV_ITEMS.map((item) => {
            const active = "exact" in item && item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-10 items-center gap-3 rounded-xs px-3 py-2 text-sm transition-colors ${
                  active ? "bg-card font-semibold text-burgundy" : "text-on-dark hover:bg-nav-hover hover:text-white"
                }`}
              >
                <DashboardIcon name={item.icon} className="size-[18px]" />
                <span className="flex-1">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-6 border-t border-white/15 px-3 pt-4">
        <button
          type="button"
          onClick={() => logout()}
          className="flex w-full items-center gap-3 text-left"
          aria-label={`Αποσύνδεση ${displayName}`}
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-seal text-xs font-semibold text-gold-on-dark">
            {initials}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-white">{displayName}</span>
            <span className="block truncate text-[11px] text-on-dark">{user?.email}</span>
          </span>
          <DashboardIcon name="chevron-right" className="size-3.5 shrink-0 text-on-dark" />
        </button>
      </div>
    </aside>
  );
}

export function AdminShell({
  children,
  topBar,
}: {
  children: React.ReactNode;
  topBar?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  // Close the phone menu after navigation (adjusted during render, not in an effect).
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setOpen(false);
  }

  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink lg:flex-row">
      <header className="on-dark sticky top-0 z-40 flex h-14 items-center justify-between bg-burgundy-deep px-4 lg:hidden">
        <Link href="/admin" className="font-atelier text-2xl leading-none text-gold">
          YIDO Admin
        </Link>
        <button
          type="button"
          className="inline-flex size-10 items-center justify-center rounded-xs border border-white/15 text-white"
          aria-expanded={open}
          aria-label={open ? "Κλείσιμο μενού" : "Άνοιγμα μενού"}
          onClick={() => setOpen((value) => !value)}
        >
          <span className="relative block h-3.5 w-4">
            <span className={`absolute left-0 top-0 h-px w-4 bg-current transition ${open ? "top-1.5 rotate-45" : ""}`} />
            <span className={`absolute left-0 top-1.5 h-px w-4 bg-current ${open ? "opacity-0" : ""}`} />
            <span className={`absolute bottom-0 left-0 h-px w-4 bg-current transition ${open ? "top-1.5 -rotate-45" : ""}`} />
          </span>
        </button>
      </header>
      {open ? (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-ink/40 lg:hidden"
          aria-label="Κλείσιμο μενού"
          onClick={() => setOpen(false)}
        />
      ) : null}
      <div
        className={`fixed inset-y-0 left-0 z-50 transition-transform duration-200 lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <AdminSidebar onNavigate={() => setOpen(false)} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        {topBar}
        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}

export function AdminTopBar({ onLogout }: { onLogout: () => void }) {
  return (
    <header className="flex flex-col gap-3 px-4 py-6 sm:flex-row sm:items-center sm:justify-between md:px-12 md:py-10">
      <div className="flex items-center gap-2">
        <p className="font-atelier text-2xl text-burgundy-deep md:text-[28px]">Διαχείριση συστήματος</p>
      </div>
      <div className="flex items-center gap-4 text-sm">
        <Link href="/dashboard" className="font-medium text-burgundy hover:underline">
          Portal Πελατών
        </Link>
        <span className="size-1 rounded-full bg-rule" aria-hidden />
        <button
          type="button"
          onClick={onLogout}
          className="font-medium text-muted hover:text-ink"
        >
          Αποσύνδεση
        </button>
      </div>
    </header>
  );
}
