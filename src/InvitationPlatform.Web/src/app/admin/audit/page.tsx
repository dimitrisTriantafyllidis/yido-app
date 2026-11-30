"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import {
  AdminEmptyRow, AdminPageTitle, AdminPager, AdminTable, adminButtonGhost, adminInput,
  downloadAdminFile, formatDateTime,
} from "@/components/admin/admin-ui";

interface AuditRow {
  id: string;
  action: string;
  actorEmail: string | null;
  tenantId: string | null;
  tenantName: string | null;
  eventId: string | null;
  entityType: string | null;
  entityId: string | null;
  details: string | null;
  ipAddress: string | null;
  createdAt: string;
}

const QUICK_ACTIONS = [
  { value: "", label: "Όλες οι ενέργειες" },
  { value: "impersonat", label: "Impersonation" },
  { value: "export", label: "Εξαγωγές" },
  { value: "import", label: "Εισαγωγές" },
  { value: "checkout", label: "Πληρωμές" },
  { value: "event.date_changed", label: "Αλλαγές ημερομηνίας" },
  { value: "admin.", label: "Ενέργειες διαχειριστών" },
  { value: "gdpr", label: "GDPR" },
];

/** Audit log viewer (backlog §3): search by action, user, tenant and date; export as CSV. */
export default function AdminAuditPage() {
  const [filters, setFilters] = useState({ action: "", user: "", tenantId: "", from: "", to: "" });
  const [applied, setApplied] = useState(filters);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: AuditRow[]; total: number; pageSize: number } | null>(null);
  const [loading, setLoading] = useState(true);

  const query = useCallback(() => {
    const p = new URLSearchParams();
    Object.entries(applied).forEach(([k, v]) => v && p.set(k, v));
    return p;
  }, [applied]);

  useEffect(() => {
    let cancelled = false;
    const p = query();
    p.set("page", String(page));
    api<{ items: AuditRow[]; total: number; pageSize: number }>(`/api/v1/admin/audit-logs?${p}`)
      .then((r) => !cancelled && setData(r))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [query, page]);

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setPage(1);
    setApplied(filters);
  };

  return (
    <div className="max-w-7xl">
      <AdminPageTitle title="Αρχείο ενεργειών">
        <button
          className={adminButtonGhost}
          onClick={() => downloadAdminFile(`/api/v1/admin/audit-logs/export.csv?${query()}`, "audit.csv")}
        >
          Εξαγωγή CSV
        </button>
      </AdminPageTitle>

      <form onSubmit={search} className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <select className={adminInput} value={filters.action} onChange={(e) => setFilters({ ...filters, action: e.target.value })}>
          {QUICK_ACTIONS.map((a) => (
            <option key={a.value} value={a.value}>{a.label}</option>
          ))}
        </select>
        <input className={adminInput} placeholder="Email χρήστη" value={filters.user} onChange={(e) => setFilters({ ...filters, user: e.target.value })} />
        <input className={adminInput} placeholder="Tenant ID" value={filters.tenantId} onChange={(e) => setFilters({ ...filters, tenantId: e.target.value.trim() })} />
        <input className={adminInput} type="date" aria-label="Από" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} />
        <input className={adminInput} type="date" aria-label="Έως" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} />
        <button type="submit" className={adminButtonGhost}>Αναζήτηση</button>
      </form>

      <p className="mb-2 text-sm text-gray-500">{data ? `${data.total} εγγραφές` : ""}</p>
      <AdminTable head={["Ημ/νία", "Ενέργεια", "Χρήστης", "Πελάτης", "Λεπτομέρειες", "IP"]} minWidth={960}>
        {loading ? (
          <AdminEmptyRow cols={6} text="Φόρτωση..." />
        ) : !data || data.items.length === 0 ? (
          <AdminEmptyRow cols={6} text="Δεν βρέθηκαν εγγραφές" />
        ) : (
          data.items.map((r) => (
            <tr key={r.id} className={r.action.startsWith("impersonation") || r.action.startsWith("admin.impersonate") ? "bg-amber-50/60" : "hover:bg-gray-50"}>
              <td className="whitespace-nowrap px-4 py-2.5 text-gray-500">{formatDateTime(r.createdAt)}</td>
              <td className="px-4 py-2.5 font-mono text-xs text-gray-900">{r.action}</td>
              <td className="px-4 py-2.5 text-gray-700">{r.actorEmail ?? "—"}</td>
              <td className="px-4 py-2.5 text-gray-700">{r.tenantName ?? "—"}</td>
              <td className="max-w-md break-words px-4 py-2.5 text-xs text-gray-600">
                {[r.entityType, r.details].filter(Boolean).join(" · ") || "—"}
              </td>
              <td className="px-4 py-2.5 text-xs text-gray-400">{r.ipAddress ?? ""}</td>
            </tr>
          ))
        )}
      </AdminTable>
      {data ? <AdminPager page={page} total={data.total} pageSize={data.pageSize} onPage={(p) => { setLoading(true); setPage(p); }} /> : null}
    </div>
  );
}
