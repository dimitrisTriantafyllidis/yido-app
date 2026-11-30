"use client";

import { useEffect, useState } from "react";
import { api, ApiError, getApiErrorMessage } from "@/lib/api";
import {
  AdminEmptyRow, AdminPageTitle, AdminTable, adminButton, adminButtonGhost, adminInput, formatDateTime,
} from "@/components/admin/admin-ui";

interface GdprRow {
  id: string;
  email: string;
  type: string;
  status: string;
  receivedAt: string;
  dueAt: string;
  completedAt: string | null;
  notes: string | null;
  overdue: boolean;
}

const TYPES: Record<string, string> = {
  Access: "Πρόσβαση",
  Deletion: "Διαγραφή",
  Rectification: "Διόρθωση",
  Portability: "Φορητότητα",
  Objection: "Εναντίωση",
  Other: "Άλλο",
};
const STATUSES: Record<string, string> = { Open: "Ανοιχτό", Done: "Ολοκληρώθηκε", Rejected: "Απορρίφθηκε" };

/** GDPR request log (backlog §3): every request with its one-month deadline. */
export default function AdminGdprPage() {
  const [rows, setRows] = useState<GdprRow[] | null>(null);
  const [version, setVersion] = useState(0);
  const [form, setForm] = useState({ email: "", type: "Access", receivedAt: "", notes: "" });
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api<GdprRow[]>("/api/v1/admin/gdpr-requests").then((r) => !cancelled && setRows(r));
    return () => {
      cancelled = true;
    };
  }, [version]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await api("/api/v1/admin/gdpr-requests", {
        method: "POST",
        body: JSON.stringify({ email: form.email, type: form.type, receivedAt: form.receivedAt || null, notes: form.notes || null }),
      });
      setForm({ email: "", type: "Access", receivedAt: "", notes: "" });
      setVersion((v) => v + 1);
    } catch (err) {
      setError(err instanceof ApiError ? getApiErrorMessage(err) : "Η καταχώριση απέτυχε.");
    }
  };

  const setStatus = async (row: GdprRow, status: string) => {
    const notes = status === "Open" ? row.notes : prompt("Σημείωση (τι έγινε):", row.notes ?? "") ?? row.notes;
    await api(`/api/v1/admin/gdpr-requests/${row.id}`, { method: "PUT", body: JSON.stringify({ status, notes }) });
    setVersion((v) => v + 1);
  };

  return (
    <div className="max-w-6xl">
      <AdminPageTitle title="Αιτήματα GDPR" />
      <p className="mb-4 text-sm text-gray-500">
        Καταγράψτε κάθε αίτημα πρόσβασης, διαγραφής ή διόρθωσης. Η απάντηση οφείλεται μέσα σε έναν μήνα.
      </p>

      <form onSubmit={add} className="mb-6 grid gap-2 rounded-lg border border-gray-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <input className={adminInput} type="email" required placeholder="Email αιτούντος" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <select className={adminInput} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
          {Object.entries(TYPES).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        <input className={adminInput} type="date" aria-label="Ημερομηνία παραλαβής" value={form.receivedAt} onChange={(e) => setForm({ ...form, receivedAt: e.target.value })} />
        <input className={adminInput} placeholder="Σημείωση" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        <button className={adminButton}>Καταχώριση</button>
        {error ? <p className="text-sm text-red-600 sm:col-span-2 lg:col-span-5">{error}</p> : null}
      </form>

      <AdminTable head={["Email", "Είδος", "Παραλαβή", "Προθεσμία", "Κατάσταση", "Σημείωση", ""]} minWidth={900}>
        {!rows ? (
          <AdminEmptyRow cols={7} text="Φόρτωση..." />
        ) : rows.length === 0 ? (
          <AdminEmptyRow cols={7} text="Δεν υπάρχουν αιτήματα" />
        ) : (
          rows.map((r) => (
            <tr key={r.id} className={r.overdue ? "bg-red-50/60" : "hover:bg-gray-50"}>
              <td className="px-4 py-2.5 text-gray-900">{r.email}</td>
              <td className="px-4 py-2.5 text-gray-600">{TYPES[r.type] ?? r.type}</td>
              <td className="px-4 py-2.5 text-gray-500">{formatDateTime(r.receivedAt)}</td>
              <td className={`px-4 py-2.5 ${r.overdue ? "font-semibold text-red-700" : "text-gray-500"}`}>
                {new Date(r.dueAt).toLocaleDateString("el-GR")}
                {r.overdue ? " (εκπρόθεσμο)" : ""}
              </td>
              <td className="px-4 py-2.5 text-gray-700">{STATUSES[r.status] ?? r.status}</td>
              <td className="max-w-xs break-words px-4 py-2.5 text-xs text-gray-600">{r.notes ?? ""}</td>
              <td className="whitespace-nowrap px-4 py-2.5">
                {r.status === "Open" ? (
                  <>
                    <button className={`${adminButtonGhost} mr-1 text-xs`} onClick={() => setStatus(r, "Done")}>Ολοκληρώθηκε</button>
                    <button className={`${adminButtonGhost} text-xs`} onClick={() => setStatus(r, "Rejected")}>Απόρριψη</button>
                  </>
                ) : (
                  <button className={`${adminButtonGhost} text-xs`} onClick={() => setStatus(r, "Open")}>Ξανά ανοιχτό</button>
                )}
              </td>
            </tr>
          ))
        )}
      </AdminTable>
    </div>
  );
}
