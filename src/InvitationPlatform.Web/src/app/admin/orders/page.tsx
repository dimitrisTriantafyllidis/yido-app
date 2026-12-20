"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError, getApiErrorMessage } from "@/lib/api";
import { StatusPill, type Tone } from "@/components/atelier/ui";

interface AdminOrder {
  id: string;
  amount: number;
  currency: string;
  status: string;
  orderType: string;
  paidAt: string | null;
  createdAt: string;
  tenantName: string;
  tenantId: string;
  subscriptionId: string | null;
  vatAmount: number | null;
  billingName: string | null;
  wantsInvoice: boolean;
  companyName: string | null;
  vatNumber: string | null;
  taxOffice: string | null;
  billingAddress: string | null;
}

interface PagedResult {
  items: AdminOrder[];
  total: number;
  page: number;
  pageSize: number;
}

const STATUS_TONES: Record<string, Tone> = {
  Paid: "ok",
  Pending: "warn",
  Refunded: "warn",
  Failed: "danger",
};

export default function AdminOrdersPage() {
  const [data, setData] = useState<PagedResult | null>(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      params.set("page", page.toString());
      const result = await api<PagedResult>(`/api/v1/admin/orders?${params}`);
      setData(result);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    // Load after render; state changes once the request returns.
    void Promise.resolve().then(fetchData);
  }, [fetchData]);

  async function handleRefund(orderId: string) {
    if (!confirm("Επιστροφή χρημάτων για αυτή την παραγγελία; Η εκδήλωση θα επιστρέψει στο προηγούμενο πακέτο της.")) return;
    try {
      await api(`/api/v1/admin/orders/${orderId}/refund`, { method: "POST" });
    } catch (err) {
      alert(err instanceof ApiError ? getApiErrorMessage(err) : "Η επιστροφή απέτυχε.");
    }
    fetchData();
  }

  const totalPages = data ? Math.ceil(data.total / data.pageSize) : 0;

  return (
    <div className="max-w-6xl">
      <h1 className="font-atelier mb-6 text-[30px] leading-tight text-burgundy-deep">Παραγγελίες</h1>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-3">
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="px-3 py-2 text-sm border border-rule rounded-xs focus:outline-none"
        >
          <option value="">Όλες οι καταστάσεις</option>
          <option value="Pending">Εκκρεμείς</option>
          <option value="Paid">Πληρωμένες</option>
          <option value="Refunded">Επιστροφές</option>
          <option value="Failed">Αποτυχημένες</option>
        </select>
        {data && (
          <span className="text-sm text-muted self-center ml-auto">
            {data.total} παραγγελίες
          </span>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xs border border-rule bg-card">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-band border-b border-rule">
            <tr>
              <th className="text-left px-4 py-3 font-medium text-muted">ID</th>
              <th className="text-left px-4 py-3 font-medium text-muted">Πελάτης</th>
              <th className="text-left px-4 py-3 font-medium text-muted">Τύπος</th>
              <th className="text-right px-4 py-3 font-medium text-muted">Ποσό</th>
              <th className="text-center px-4 py-3 font-medium text-muted">Κατάσταση</th>
              <th className="text-left px-4 py-3 font-medium text-muted">Ημ/νία</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted">Φόρτωση...</td>
              </tr>
            ) : data?.items.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted">
                  Δεν βρέθηκαν παραγγελίες
                </td>
              </tr>
            ) : (
              data?.items.map((o) => (
                <tr key={o.id} className="hover:bg-band">
                  <td className="px-4 py-3 text-muted font-mono text-xs">
                    {o.id.slice(0, 8)}...
                  </td>
                  <td className="px-4 py-3 font-medium text-ink">
                    {o.tenantName}
                    {o.wantsInvoice ? (
                      <p className="mt-0.5 text-xs font-normal text-muted">
                        Τιμολόγιο: {o.companyName}, ΑΦΜ {o.vatNumber}, ΔΟΥ {o.taxOffice}, {o.billingAddress}
                      </p>
                    ) : o.billingName ? (
                      <p className="mt-0.5 text-xs font-normal text-muted">Απόδειξη: {o.billingName}</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-muted">{o.orderType}</td>
                  <td className="px-4 py-3 text-right text-ink font-medium">
                    {o.amount.toFixed(2)}€
                    {o.vatAmount !== null ? (
                      <p className="text-xs font-normal text-muted">ΦΠΑ {o.vatAmount.toFixed(2)}€</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <StatusPill tone={STATUS_TONES[o.status] ?? "neutral"}>{o.status}</StatusPill>
                  </td>
                  <td className="px-4 py-3 text-muted">
                    {new Date(o.createdAt).toLocaleDateString("el")}
                  </td>
                  <td className="px-4 py-3">
                    {o.status === "Paid" && (
                      <button
                        onClick={() => handleRefund(o.id)}
                        className="text-xs text-danger hover:underline cursor-pointer"
                      >
                        Επιστροφή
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
