"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { AdminPageTitle, adminButton, adminButtonGhost, adminInput, formatDateTime } from "@/components/admin/admin-ui";

interface SupportRow {
  id: string;
  email: string;
  tenantId: string | null;
  tenantName: string | null;
  eventId: string | null;
  message: string;
  pageUrl: string | null;
  userAgent: string | null;
  status: string;
  minutesSpent: number;
  adminNotes: string | null;
  createdAt: string;
}

const STATUSES: Record<string, string> = { New: "Νέο", InProgress: "Σε εξέλιξη", Resolved: "Λύθηκε" };

/** "Report a problem" inbox (backlog §3). Minutes logged here feed the KPI page. */
export default function AdminSupportPage() {
  const [filter, setFilter] = useState("");
  const [rows, setRows] = useState<SupportRow[] | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api<SupportRow[]>(`/api/v1/admin/support-requests${filter ? `?status=${filter}` : ""}`).then((r) => !cancelled && setRows(r));
    return () => {
      cancelled = true;
    };
  }, [filter, version]);

  return (
    <div className="max-w-5xl">
      <AdminPageTitle title="Υποστήριξη">
        <select className={adminInput} value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">Όλα</option>
          {Object.entries(STATUSES).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </AdminPageTitle>

      {!rows ? (
        <p className="text-gray-400">Φόρτωση...</p>
      ) : rows.length === 0 ? (
        <p className="rounded-lg border border-gray-200 bg-white px-4 py-8 text-center text-gray-400">Δεν υπάρχουν αναφορές.</p>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <SupportCard key={r.id} row={r} onSaved={() => setVersion((v) => v + 1)} />
          ))}
        </div>
      )}
    </div>
  );
}

function SupportCard({ row, onSaved }: { row: SupportRow; onSaved: () => void }) {
  const [status, setStatus] = useState(row.status);
  const [minutes, setMinutes] = useState(row.minutesSpent);
  const [notes, setNotes] = useState(row.adminNotes ?? "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await api(`/api/v1/admin/support-requests/${row.id}`, {
        method: "PUT",
        body: JSON.stringify({ status, minutesSpent: minutes, adminNotes: notes || null }),
      });
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2 text-sm">
        <div>
          <p className="font-medium text-gray-900">{row.email}</p>
          <p className="text-xs text-gray-500">
            {row.tenantName ?? "Χωρίς λογαριασμό"} · {formatDateTime(row.createdAt)}
            {row.eventId ? ` · εκδήλωση ${row.eventId.slice(0, 8)}` : ""}
          </p>
        </div>
        <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700">{STATUSES[row.status] ?? row.status}</span>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-sm text-gray-800">{row.message}</p>
      <p className="mt-2 break-all text-xs text-gray-400">
        {row.pageUrl ? `Σελίδα: ${row.pageUrl}` : ""} {row.userAgent ? `· ${row.userAgent}` : ""}
      </p>
      <div className="mt-3 grid gap-2 border-t border-gray-100 pt-3 sm:grid-cols-[auto_auto_1fr_auto]">
        <select className={adminInput} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Κατάσταση">
          {Object.entries(STATUSES).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-gray-600">
          Λεπτά
          <input className={`${adminInput} w-20`} type="number" min={0} value={minutes} onChange={(e) => setMinutes(Number(e.target.value) || 0)} />
        </label>
        <input className={adminInput} placeholder="Σημείωση" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <button className={saving ? adminButtonGhost : adminButton} disabled={saving} onClick={save}>
          Αποθήκευση
        </button>
      </div>
    </article>
  );
}
