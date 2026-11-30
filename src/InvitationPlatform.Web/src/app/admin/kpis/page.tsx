"use client";

import { useEffect, useState } from "react";
import { api, ApiError, getApiErrorMessage } from "@/lib/api";
import {
  AdminEmptyRow, AdminPageTitle, AdminTable, adminButton, adminButtonGhost, adminInput, formatEuro,
} from "@/components/admin/admin-ui";

interface Kpis {
  from: string;
  to: string;
  funnel: {
    signedUp: number;
    eventsCreated: number;
    invitationsCompleted: number;
    published: number;
    firstRsvp: number;
    purchased: number;
  };
  revenue: {
    total: number;
    paidOrders: number;
    paidEvents: number;
    byPackage: { package: string; orders: number; revenue: number }[];
    averageOrderValueWithExtras: number | null;
    averageOrderValueWithoutExtras: number | null;
    conversionToPaid: number | null;
  };
  refunds: { count: number; amount: number };
  support: { minutes: number; minutesPerPaidEvent: number | null };
  partnerSales: null;
  cac: { month: string; channel: string; spend: number; customers: number; cac: number | null }[];
}

interface Spend {
  id: string;
  month: string;
  channel: string;
  amountEur: number;
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** KPI page for the weekly review (backlog §3). */
export default function AdminKpisPage() {
  const today = new Date();
  const [range, setRange] = useState({ from: isoDay(new Date(today.getTime() - 29 * 86400000)), to: isoDay(today) });
  const [applied, setApplied] = useState(range);
  const [kpis, setKpis] = useState<Kpis | null>(null);
  const [spend, setSpend] = useState<Spend[]>([]);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api<Kpis>(`/api/v1/admin/kpis?from=${applied.from}&to=${applied.to}`).then((r) => !cancelled && setKpis(r));
    api<Spend[]>("/api/v1/admin/ad-spend").then((r) => !cancelled && setSpend(r));
    return () => {
      cancelled = true;
    };
  }, [applied, version]);

  const funnel = kpis
    ? [
        ["Εγγραφές", kpis.funnel.signedUp],
        ["Εκδηλώσεις", kpis.funnel.eventsCreated],
        ["Ολοκληρωμένες προσκλήσεις", kpis.funnel.invitationsCompleted],
        ["Δημοσιεύσεις", kpis.funnel.published],
        ["Πρώτο RSVP", kpis.funnel.firstRsvp],
        ["Αγορές", kpis.funnel.purchased],
      ] as const
    : [];
  const maxFunnel = Math.max(1, ...funnel.map(([, v]) => v));

  return (
    <div className="max-w-6xl">
      <AdminPageTitle title="Δείκτες (KPI)">
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setApplied(range);
          }}
        >
          <input className={adminInput} type="date" aria-label="Από" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
          <input className={adminInput} type="date" aria-label="Έως" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
          <button className={adminButtonGhost}>Εφαρμογή</button>
        </form>
      </AdminPageTitle>

      {!kpis ? (
        <p className="text-gray-400">Φόρτωση...</p>
      ) : (
        <div className="space-y-6">
          <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Έσοδα" value={formatEuro(kpis.revenue.total)} hint={`${kpis.revenue.paidOrders} πληρωμένες παραγγελίες`} />
            <Stat label="Μέση αξία ανά εκδήλωση" value={formatEuro(kpis.revenue.averageOrderValueWithExtras)} hint={`χωρίς extras: ${formatEuro(kpis.revenue.averageOrderValueWithoutExtras)}`} />
            <Stat
              label="Μετατροπή σε πληρωμή"
              value={kpis.revenue.conversionToPaid === null ? "—" : `${(kpis.revenue.conversionToPaid * 100).toFixed(1)}%`}
              hint={`${kpis.revenue.paidEvents} από ${kpis.funnel.eventsCreated} εκδηλώσεις`}
            />
            <Stat label="Επιστροφές" value={String(kpis.refunds.count)} hint={formatEuro(kpis.refunds.amount)} />
            <Stat label="Λεπτά υποστήριξης" value={String(kpis.support.minutes)} hint={`ανά πληρωμένη εκδήλωση: ${kpis.support.minutesPerPaidEvent ?? "—"}`} />
            <Stat label="Πωλήσεις συνεργατών" value="—" hint="Μετά το partner πρόγραμμα (§2.8)" />
          </section>

          <section className="rounded-lg border border-gray-200 bg-white p-4">
            <h2 className="mb-3 text-sm font-semibold text-gray-900">Funnel</h2>
            <div className="space-y-2">
              {funnel.map(([label, value]) => (
                <div key={label} className="grid grid-cols-[minmax(0,180px)_1fr_auto] items-center gap-3 text-sm">
                  <span className="truncate text-gray-600">{label}</span>
                  <div className="h-3 rounded bg-gray-100">
                    <div className="h-3 rounded bg-[#2E5A4C]" style={{ width: `${(value / maxFunnel) * 100}%` }} />
                  </div>
                  <span className="w-10 text-right font-medium tabular-nums text-gray-900">{value}</span>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h2 className="mb-2 text-sm font-semibold text-gray-900">Παραγγελίες ανά πακέτο</h2>
            <AdminTable head={["Πακέτο", "Παραγγελίες", "Έσοδα"]} minWidth={420}>
              {kpis.revenue.byPackage.length === 0 ? (
                <AdminEmptyRow cols={3} text="Καμία πληρωμή σε αυτό το διάστημα" />
              ) : (
                kpis.revenue.byPackage.map((p) => (
                  <tr key={p.package}>
                    <td className="px-4 py-2.5 text-gray-900">{p.package}</td>
                    <td className="px-4 py-2.5 tabular-nums text-gray-700">{p.orders}</td>
                    <td className="px-4 py-2.5 tabular-nums text-gray-700">{formatEuro(p.revenue)}</td>
                  </tr>
                ))
              )}
            </AdminTable>
          </section>

          <section>
            <h2 className="mb-1 text-sm font-semibold text-gray-900">Κόστος απόκτησης πελάτη (CAC)</h2>
            <p className="mb-2 text-xs text-gray-500">
              Δαπάνη ανά κανάλι ÷ νέοι πελάτες που πλήρωσαν πρώτη φορά εκείνο τον μήνα και ήρθαν από αυτό το κανάλι
              (utm_source).
            </p>
            <AdminTable head={["Μήνας", "Κανάλι", "Δαπάνη", "Νέοι πελάτες", "CAC"]} minWidth={520}>
              {kpis.cac.length === 0 ? (
                <AdminEmptyRow cols={5} text="Καταχωρίστε δαπάνες παρακάτω" />
              ) : (
                kpis.cac.map((c) => (
                  <tr key={`${c.month}-${c.channel}`}>
                    <td className="px-4 py-2.5 text-gray-700">{c.month}</td>
                    <td className="px-4 py-2.5 text-gray-900">{c.channel}</td>
                    <td className="px-4 py-2.5 tabular-nums text-gray-700">{formatEuro(c.spend)}</td>
                    <td className="px-4 py-2.5 tabular-nums text-gray-700">{c.customers}</td>
                    <td className="px-4 py-2.5 tabular-nums font-medium text-gray-900">{formatEuro(c.cac)}</td>
                  </tr>
                ))
              )}
            </AdminTable>
          </section>

          <AdSpendEditor spend={spend} onSaved={() => setVersion((v) => v + 1)} />
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900">{value}</p>
      {hint ? <p className="mt-1 text-xs text-gray-500">{hint}</p> : null}
    </div>
  );
}

function AdSpendEditor({ spend, onSaved }: { spend: Spend[]; onSaved: () => void }) {
  const [form, setForm] = useState({ month: new Date().toISOString().slice(0, 7), channel: "", amount: "" });
  const [error, setError] = useState("");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await api("/api/v1/admin/ad-spend", {
        method: "PUT",
        body: JSON.stringify({ month: form.month, channel: form.channel, amountEur: Number(form.amount.replace(",", ".")) || 0 }),
      });
      setForm({ ...form, channel: "", amount: "" });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? getApiErrorMessage(err) : "Η αποθήκευση απέτυχε.");
    }
  };

  return (
    <section className="rounded-lg border border-gray-200 bg-white p-4">
      <h2 className="mb-1 text-sm font-semibold text-gray-900">Μηνιαία διαφημιστική δαπάνη</h2>
      <p className="mb-3 text-xs text-gray-500">
        Το κανάλι πρέπει να ταιριάζει με το utm_source των συνδέσμων (π.χ. instagram, google, facebook). Ποσό 0 το
        διαγράφει.
      </p>
      <form onSubmit={save} className="mb-3 flex flex-wrap gap-2">
        <input className={adminInput} type="month" aria-label="Μήνας" value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })} required />
        <input className={adminInput} placeholder="Κανάλι" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })} required />
        <input className={`${adminInput} w-28`} inputMode="decimal" placeholder="€" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
        <button className={adminButton}>Αποθήκευση</button>
      </form>
      {error ? <p className="mb-2 text-sm text-red-600">{error}</p> : null}
      {spend.length > 0 ? (
        <ul className="divide-y divide-gray-100 text-sm">
          {spend.slice(0, 24).map((s) => (
            <li key={s.id} className="flex justify-between py-1.5">
              <span className="text-gray-600">{s.month} · {s.channel}</span>
              <span className="tabular-nums text-gray-900">{formatEuro(s.amountEur)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
