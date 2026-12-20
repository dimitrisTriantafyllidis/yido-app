"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import {
  AdminEmptyRow, AdminPageTitle, AdminPager, AdminTable, adminButtonGhost, adminInput,
  downloadAdminFile, formatDateTime,
} from "@/components/admin/admin-ui";

interface Entry {
  id: string;
  email: string;
  eventType: string | null;
  eventMonth: string | null;
  createdAt: string;
  confirmedAt: string | null;
  unsubscribedAt: string | null;
  utmSource: string | null;
}

interface WaitlistData {
  items: Entry[];
  total: number;
  pageSize: number;
  counts: { total: number; confirmed: number; pending: number; unsubscribed: number };
}

/** Waitlist with export (backlog §3). Only confirmed, subscribed people are exported. */
export default function AdminWaitlistPage() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<WaitlistData | null>(null);

  useEffect(() => {
    let cancelled = false;
    const p = new URLSearchParams({ page: String(page) });
    if (search) p.set("q", search);
    api<WaitlistData>(`/api/v1/admin/waitlist?${p}`).then((r) => !cancelled && setData(r));
    return () => {
      cancelled = true;
    };
  }, [page, search]);

  const status = (e: Entry) =>
    e.unsubscribedAt ? (
      <span className="rounded bg-band px-2 py-0.5 text-xs text-muted">Διαγράφηκε</span>
    ) : e.confirmedAt ? (
      <span className="rounded bg-ok-bg px-2 py-0.5 text-xs text-ok">Επιβεβαιωμένο</span>
    ) : (
      <span className="rounded bg-warn-bg px-2 py-0.5 text-xs text-warn">Αναμονή email</span>
    );

  return (
    <div className="max-w-6xl">
      <AdminPageTitle title="Λίστα αναμονής">
        <button className={adminButtonGhost} onClick={() => downloadAdminFile("/api/v1/waitlist/export.csv", "waitlist.csv")}>
          Εξαγωγή επιβεβαιωμένων (CSV)
        </button>
      </AdminPageTitle>

      {data ? (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Σύνολο", data.counts.total],
            ["Επιβεβαιωμένα", data.counts.confirmed],
            ["Αναμονή email", data.counts.pending],
            ["Διαγραφές", data.counts.unsubscribed],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xs border border-rule bg-card p-3">
              <p className="text-xs text-muted">{label}</p>
              <p className="text-xl font-bold text-ink">{value}</p>
            </div>
          ))}
        </div>
      ) : null}

      <form
        className="mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setSearch(q);
        }}
      >
        <input className={`${adminInput} flex-1`} placeholder="Αναζήτηση email" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className={adminButtonGhost}>Αναζήτηση</button>
      </form>

      <AdminTable head={["Email", "Εκδήλωση", "Μήνας", "Πηγή", "Εγγραφή", "Κατάσταση"]}>
        {!data ? (
          <AdminEmptyRow cols={6} text="Φόρτωση..." />
        ) : data.items.length === 0 ? (
          <AdminEmptyRow cols={6} text="Η λίστα είναι άδεια" />
        ) : (
          data.items.map((e) => (
            <tr key={e.id} className="hover:bg-band">
              <td className="px-4 py-2.5 text-ink">{e.email}</td>
              <td className="px-4 py-2.5 text-muted">{e.eventType ?? "—"}</td>
              <td className="px-4 py-2.5 text-muted">{e.eventMonth ?? "—"}</td>
              <td className="px-4 py-2.5 text-muted">{e.utmSource ?? "—"}</td>
              <td className="px-4 py-2.5 text-muted">{formatDateTime(e.createdAt)}</td>
              <td className="px-4 py-2.5">{status(e)}</td>
            </tr>
          ))
        )}
      </AdminTable>
      {data ? <AdminPager page={page} total={data.total} pageSize={data.pageSize} onPage={setPage} /> : null}
    </div>
  );
}
