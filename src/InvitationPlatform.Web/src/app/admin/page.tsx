"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { DashboardIcon } from "@/components/dashboard/dashboard-icons";
import { api } from "@/lib/api";

interface DashboardData {
  totalCustomers: number;
  activeCustomers: number;
  totalEvents: number;
  publishedEvents: number;
  totalRsvps: number;
  activeSubscriptions: number;
  totalRevenue: number;
  recentEvents: {
    id: string;
    title: string;
    eventType: string;
    status: string;
    createdAt: string;
    tenantName: string;
  }[];
  recentOrders: {
    id: string;
    amount: number;
    currency: string;
    status: string;
    createdAt: string;
    tenantName: string;
    packageName: string | null;
  }[];
}

const EVENT_STATUS_STYLES: Record<string, string> = {
  Published: "bg-ok-bg text-ok",
  Draft: "bg-paper text-muted",
  Archived: "bg-paper text-muted",
};

const ORDER_STATUS_STYLES: Record<string, string> = {
  Paid: "bg-ok-bg text-ok",
  Pending: "bg-warn-bg text-warn",
  Refunded: "bg-danger-bg text-danger",
  Failed: "bg-danger-bg text-danger",
};

function formatShortDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString("el-GR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function inferPackageName(amount: number, packageName: string | null) {
  if (packageName) return packageName;
  if (amount >= 199) return "Platinum";
  if (amount >= 119) return "Gold";
  if (amount >= 49) return "Silver";
  if (amount === 0) return "Free";
  return "—";
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<DashboardData>("/api/v1/admin/dashboard")
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="size-8 animate-spin rounded-full border-2 border-gold border-t-transparent" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="px-6 py-12 text-center text-danger md:px-12">
        Σφάλμα φόρτωσης dashboard
      </div>
    );
  }

  const stats = [
    {
      label: "Πελάτες",
      value: data.totalCustomers,
      sub: `${data.activeCustomers} ενεργοί χρήστες`,
      icon: "users" as const,
    },
    {
      label: "Εκδηλώσεις",
      value: data.totalEvents,
      sub: `${data.publishedEvents} δημοσιευμένες`,
      icon: "calendar-check" as const,
    },
    {
      label: "RSVPs",
      value: data.totalRsvps,
      sub: "Συνολικές απαντήσεις",
      icon: "bar-chart" as const,
    },
    {
      label: "Συνδρομές",
      value: data.activeSubscriptions,
      sub: "Ενεργές εκδηλώσεις",
      icon: "package" as const,
    },
    {
      label: "Έσοδα",
      value: `${data.totalRevenue.toFixed(2)}€`,
      sub: "Συνολικές εισπράξεις",
      icon: "credit-card" as const,
    },
  ];

  return (
    <main className="flex flex-col gap-8 px-6 pb-12 md:px-12">
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {stats.map((stat) => (
          <AdminStatCard
            key={stat.label}
            label={stat.label}
            value={stat.value}
            sub={stat.sub}
            icon={stat.icon}
          />
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <div className="border border-rule bg-card p-6">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-atelier text-xl text-ink">Πρόσφατες Εκδηλώσεις</h2>
            <Link href="/admin/events" className="text-[13px] font-semibold text-burgundy hover:underline">
              Όλες
            </Link>
          </div>
          {data.recentEvents.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">Δεν υπάρχουν εκδηλώσεις</p>
          ) : (
            <ul>
              {data.recentEvents.map((event, index) => (
                <li
                  key={event.id}
                  className={`flex items-center justify-between gap-4 py-3 ${
                    index < data.recentEvents.length - 1 ? "border-b border-rule" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{event.title}</p>
                    <p className="truncate text-xs text-muted">{event.tenantName}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-4">
                    <span className="text-[13px] text-muted">
                      {formatShortDate(event.createdAt)}
                    </span>
                    <span
                      className={`rounded-xs px-2 py-1 text-[11px] font-semibold ${
 EVENT_STATUS_STYLES[event.status] ?? EVENT_STATUS_STYLES.Draft
 }`}
                    >
                      {event.status}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border border-rule bg-card p-6">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-atelier text-xl text-ink">Πρόσφατες Παραγγελίες</h2>
            <Link href="/admin/orders" className="text-[13px] font-semibold text-burgundy hover:underline">
              Όλες
            </Link>
          </div>
          {data.recentOrders.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">Δεν υπάρχουν παραγγελίες</p>
          ) : (
            <ul>
              {data.recentOrders.map((order, index) => (
                <li
                  key={order.id}
                  className={`flex items-center justify-between gap-4 py-3 ${
                    index < data.recentOrders.length - 1 ? "border-b border-rule" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink">{order.amount.toFixed(2)}€</p>
                    <p className="truncate text-xs text-muted">{order.tenantName}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-4">
                    <div className="text-right">
                      <p className="text-xs font-semibold text-burgundy">
                        {inferPackageName(order.amount, order.packageName)}
                      </p>
                      <p className="text-[11px] text-muted">
                        {formatShortDate(order.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`rounded-xs px-2 py-1 text-[11px] font-semibold ${
 ORDER_STATUS_STYLES[order.status] ?? "bg-paper text-muted"
 }`}
                    >
                      {order.status}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </main>
  );
}

function AdminStatCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: ReactNode;
  sub: string;
  icon: "users" | "calendar-check" | "bar-chart" | "package" | "credit-card";
}) {
  return (
    <div className="border border-rule bg-card p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold tracking-wide text-muted">{label}</p>
        <span className="rounded-xs bg-paper p-1.5">
          <DashboardIcon name={icon} className="size-3.5 text-muted" />
        </span>
      </div>
      <p className="mt-3 text-2xl font-bold text-ink">{value}</p>
      <p className="mt-1 text-[11px] text-muted">{sub}</p>
    </div>
  );
}
