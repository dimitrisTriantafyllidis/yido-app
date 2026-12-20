"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";

interface AdminUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isSystemAdmin: boolean;
  isDeleted: boolean;
  lockoutEnd: string | null;
  createdAt: string;
  tenantCount: number;
  roles: string[];
}

interface PagedResult {
  items: AdminUser[];
  total: number;
  page: number;
  pageSize: number;
}

function statusLabel(user: AdminUser): { text: string; className: string } {
  if (user.isDeleted) {
    return { text: "Διαγραμμένος", className: "bg-band text-muted" };
  }
  if (user.lockoutEnd && new Date(user.lockoutEnd) > new Date()) {
    return { text: "Κλειδωμένος", className: "bg-danger-bg text-danger" };
  }
  return { text: "Ενεργός", className: "bg-ok-bg text-ok" };
}

export default function AdminUsersPage() {
  const [data, setData] = useState<PagedResult | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      params.set("page", page.toString());
      const result = await api<PagedResult>(`/api/v1/admin/users?${params}`);
      setData(result);
    } finally {
      setLoading(false);
    }
  }, [search, page]);

  useEffect(() => {
    // Load after render; state changes once the request returns.
    void Promise.resolve().then(fetchData);
  }, [fetchData]);

  const totalPages = data ? Math.ceil(data.total / data.pageSize) : 0;

  return (
    <div className="max-w-6xl">
      <h1 className="font-atelier mb-6 text-[30px] leading-tight text-burgundy-deep">Χρήστες</h1>

      <div className="mb-4 flex flex-wrap gap-3">
        <input
          type="text"
          placeholder="Αναζήτηση email ή ονόματος..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="w-full rounded-sm border border-rule px-3 py-2 text-sm focus:border-burgundy focus:outline-none focus:ring-2 focus:ring-burgundy/20 sm:w-72"
        />
        {data && (
          <span className="text-sm text-muted self-center ml-auto">
            {data.total} χρήστες
          </span>
        )}
      </div>

      <div className="overflow-x-auto rounded-xs border border-rule bg-card">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-band border-b border-rule">
            <tr>
              <th className="text-left px-4 py-3 font-medium text-muted">Όνομα</th>
              <th className="text-left px-4 py-3 font-medium text-muted">Email</th>
              <th className="text-left px-4 py-3 font-medium text-muted">Ρόλοι</th>
              <th className="text-center px-4 py-3 font-medium text-muted">Κατάσταση</th>
              <th className="text-center px-4 py-3 font-medium text-muted">Tenants</th>
              <th className="text-left px-4 py-3 font-medium text-muted">Ημ/νία</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted">
                  Φόρτωση...
                </td>
              </tr>
            ) : data?.items.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted">
                  Δεν βρέθηκαν χρήστες
                </td>
              </tr>
            ) : (
              data?.items.map((u) => {
                const status = statusLabel(u);
                return (
                  <tr key={u.id} className="hover:bg-band">
                    <td className="px-4 py-3 font-medium text-ink">
                      {u.firstName} {u.lastName}
                      {u.isSystemAdmin && (
                        <span className="ml-2 text-xs text-burgundy">Admin</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted">{u.email}</td>
                    <td className="px-4 py-3 text-muted">
                      {u.roles.length > 0 ? u.roles.join(", ") : "—"}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-block text-xs px-2 py-0.5 rounded ${status.className}`}
                      >
                        {status.text}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center text-muted">
                      {u.tenantCount}
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {new Date(u.createdAt).toLocaleDateString("el")}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/users/${u.id}`}
                        className="text-xs text-burgundy hover:underline"
                      >
                        Λεπτομέρειες
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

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
