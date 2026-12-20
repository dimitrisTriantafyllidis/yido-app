"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { StatusPill } from "@/components/atelier/ui";

interface AdminEvent {
  id: string;
  title: string;
  eventType: string;
  status: string;
  slug: string | null;
  eventDate: string | null;
  createdAt: string;
  tenantName: string;
  tenantId: string;
  guestCount: number;
  rsvpCount: number;
}

interface PagedResult {
  items: AdminEvent[];
  total: number;
  page: number;
  pageSize: number;
}

export default function AdminEventsPage() {
  const [data, setData] = useState<PagedResult | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (statusFilter) params.set("status", statusFilter);
      if (typeFilter) params.set("eventType", typeFilter);
      params.set("page", page.toString());
      const result = await api<PagedResult>(`/api/v1/admin/events?${params}`);
      setData(result);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, typeFilter, page]);

  useEffect(() => {
    // Load after render; state changes once the request returns.
    void Promise.resolve().then(fetchData);
  }, [fetchData]);

  async function handleUnpublish(eventId: string) {
    if (!confirm("Unpublish αυτής της εκδήλωσης;")) return;
    await api(`/api/v1/admin/events/${eventId}/unpublish`, { method: "POST" });
    fetchData();
  }

  const totalPages = data ? Math.ceil(data.total / data.pageSize) : 0;

  return (
    <div className="max-w-6xl">
      <h1 className="font-atelier mb-6 text-[30px] leading-tight text-burgundy-deep">Εκδηλώσεις</h1>

      {/* Filters */}
      <div className="flex gap-3 mb-4 flex-wrap">
        <input
          type="text"
          placeholder="Αναζήτηση..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="w-full rounded-sm border border-rule px-3 py-2 text-sm focus:border-burgundy focus:outline-none focus:ring-2 focus:ring-burgundy/20 sm:w-64"
        />
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="px-3 py-2 text-sm border border-rule rounded-xs focus:outline-none"
        >
          <option value="">Όλες οι καταστάσεις</option>
          <option value="Draft">Draft</option>
          <option value="Published">Published</option>
          <option value="Archived">Archived</option>
        </select>
        <select
          value={typeFilter}
          onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
          className="px-3 py-2 text-sm border border-rule rounded-xs focus:outline-none"
        >
          <option value="">Όλοι οι τύποι</option>
          <option value="Wedding">Wedding</option>
          <option value="Baptism">Baptism</option>
          <option value="Party">Party</option>
          <option value="Corporate">Corporate</option>
        </select>
        {data && (
          <span className="text-sm text-muted self-center ml-auto">
            {data.total} εκδηλώσεις
          </span>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xs border border-rule bg-card">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-band border-b border-rule">
            <tr>
              <th className="text-left px-4 py-3 font-medium text-muted">Τίτλος</th>
              <th className="text-left px-4 py-3 font-medium text-muted">Πελάτης</th>
              <th className="text-left px-4 py-3 font-medium text-muted">Τύπος</th>
              <th className="text-center px-4 py-3 font-medium text-muted">Κατάσταση</th>
              <th className="text-center px-4 py-3 font-medium text-muted">Guests</th>
              <th className="text-center px-4 py-3 font-medium text-muted">RSVPs</th>
              <th className="text-left px-4 py-3 font-medium text-muted">Ημ/νία</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-muted">Φόρτωση...</td>
              </tr>
            ) : data?.items.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-muted">
                  Δεν βρέθηκαν εκδηλώσεις
                </td>
              </tr>
            ) : (
              data?.items.map((e) => (
                <tr key={e.id} className="hover:bg-band">
                  <td className="px-4 py-3 font-medium text-ink">{e.title}</td>
                  <td className="px-4 py-3 text-muted">{e.tenantName}</td>
                  <td className="px-4 py-3 text-muted">{e.eventType}</td>
                  <td className="px-4 py-3 text-center">
                    <StatusPill tone={e.status === "Published" ? "ok" : e.status === "Archived" ? "warn" : "neutral"}>{e.status}</StatusPill>
                  </td>
                  <td className="px-4 py-3 text-center text-muted">{e.guestCount}</td>
                  <td className="px-4 py-3 text-center text-muted">{e.rsvpCount}</td>
                  <td className="px-4 py-3 text-muted">
                    {e.eventDate ? new Date(e.eventDate).toLocaleDateString("el") : "—"}
                  </td>
                  <td className="px-4 py-3">
                    {e.status === "Published" && (
                      <button
                        onClick={() => handleUnpublish(e.id)}
                        className="text-xs text-danger hover:underline cursor-pointer"
                      >
                        Unpublish
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-3 py-1.5 text-sm border border-rule rounded-xs disabled:opacity-50 disabled:cursor-not-allowed hover:bg-band cursor-pointer"
          >
            Προηγούμενη
          </button>
          <span className="text-sm text-muted">Σελίδα {page} από {totalPages}</span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="px-3 py-1.5 text-sm border border-rule rounded-xs disabled:opacity-50 disabled:cursor-not-allowed hover:bg-band cursor-pointer"
          >
            Επόμενη
          </button>
        </div>
      )}
    </div>
  );
}
