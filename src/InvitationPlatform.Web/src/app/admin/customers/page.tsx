"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { StatusPill, type Tone } from "@/components/atelier/ui";

interface Customer {
  id: string;
  name: string;
  slug: string;
  status: string;
  locale: string;
  createdAt: string;
  eventCount: number;
}

interface PagedResult {
  items: Customer[];
  total: number;
  page: number;
  pageSize: number;
}

const STATUS_TONES: Record<string, Tone> = {
  Active: "ok",
  Suspended: "danger",
  Closed: "neutral",
};

export default function AdminCustomersPage() {
  const [data, setData] = useState<PagedResult | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (statusFilter) params.set("status", statusFilter);
      params.set("page", page.toString());
      const result = await api<PagedResult>(`/api/v1/admin/customers?${params}`);
      setData(result);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  useEffect(() => {
    // Load after render; state changes once the request returns.
    void Promise.resolve().then(fetchData);
  }, [fetchData]);

  const totalPages = data ? Math.ceil(data.total / data.pageSize) : 0;

  return (
    <div className="max-w-6xl">
      <h1 className="font-atelier mb-6 text-[30px] leading-tight text-burgundy-deep">Πελάτες</h1>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-3">
        <input
          type="text"
          placeholder="Αναζήτηση..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="w-full rounded-sm border border-rule px-3 py-2 text-sm focus:border-burgundy focus:outline-none focus:ring-2 focus:ring-burgundy/20 sm:w-64"
        />
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-rule rounded-sm focus:outline-none focus:ring-2 focus:ring-burgundy/20"
        >
          <option value="">Όλες οι καταστάσεις</option>
          <option value="Active">Ενεργοί</option>
          <option value="Suspended">Σε αναστολή</option>
          <option value="Closed">Κλειστοί</option>
        </select>
        {data && (
          <span className="text-sm text-muted self-center ml-auto">
            {data.total} πελάτες
          </span>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xs border border-rule bg-card">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-band border-b border-rule">
            <tr>
              <th className="text-left px-4 py-3 font-medium text-muted">Όνομα</th>
              <th className="text-left px-4 py-3 font-medium text-muted">Slug</th>
              <th className="text-center px-4 py-3 font-medium text-muted">Κατάσταση</th>
              <th className="text-center px-4 py-3 font-medium text-muted">Εκδηλώσεις</th>
              <th className="text-left px-4 py-3 font-medium text-muted">Ημ/νία</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted">
                  Φόρτωση...
                </td>
              </tr>
            ) : data?.items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted">
                  Δεν βρέθηκαν πελάτες
                </td>
              </tr>
            ) : (
              data?.items.map((c) => (
                <tr key={c.id} className="hover:bg-band">
                  <td className="px-4 py-3 font-medium text-ink">{c.name}</td>
                  <td className="px-4 py-3 text-muted">{c.slug}</td>
                  <td className="px-4 py-3 text-center">
                    <StatusPill tone={STATUS_TONES[c.status] ?? "neutral"}>{c.status}</StatusPill>
                  </td>
                  <td className="px-4 py-3 text-center text-muted">{c.eventCount}</td>
                  <td className="px-4 py-3 text-muted">
                    {new Date(c.createdAt).toLocaleDateString("el")}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/customers/${c.id}`}
                      className="text-xs text-burgundy hover:underline"
                    >
                      Λεπτομέρειες
                    </Link>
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
          <span className="text-sm text-muted">
            Σελίδα {page} από {totalPages}
          </span>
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
