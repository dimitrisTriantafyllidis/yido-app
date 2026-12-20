"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";
import { ImpersonateButton } from "@/components/admin/impersonate-button";

interface CustomerDetail {
  id: string;
  name: string;
  slug: string;
  status: string;
  locale: string;
  createdAt: string;
  events: {
    id: string;
    title: string;
    eventType: string;
    status: string;
    eventDate: string | null;
    createdAt: string;
  }[];
  users: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    createdAt: string;
    isOwner: boolean;
  }[];
  subscriptions: {
    id: string;
    eventId: string;
    packageName: string;
    packageTier: string;
    status: string;
    paidAmount: number | null;
    activatedAt: string | null;
    expiresAt: string | null;
  }[];
}

export default function AdminCustomerDetailPage() {
  const params = useParams();
  const tenantId = params.id as string;
  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    try {
      const data = await api<CustomerDetail>(`/api/v1/admin/customers/${tenantId}`);
      setCustomer(data);
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  async function handleStatusChange(newStatus: string) {
    await api(`/api/v1/admin/customers/${tenantId}/status`, {
      method: "PUT",
      body: JSON.stringify({ status: newStatus }),
    });
    fetchData();
  }

  if (loading) return <div className="text-muted">Φόρτωση...</div>;
  if (!customer) return <div className="text-danger">Δεν βρέθηκε ο πελάτης</div>;

  return (
    <div className="max-w-5xl">
      <div className="mb-6">
        <Link href="/admin/customers" className="text-sm text-burgundy hover:underline">
          &larr; Πίσω στους πελάτες
        </Link>
      </div>

      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="font-atelier text-[30px] leading-tight text-burgundy-deep">{customer.name}</h1>
          <p className="text-sm text-muted">
            {customer.slug} &middot; {new Date(customer.createdAt).toLocaleDateString("el")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ImpersonateButton tenantId={customer.id} tenantName={customer.name} />
          <span
            className={`text-xs px-2 py-1 rounded ${
              customer.status === "Active"
                ? "bg-ok-bg text-ok"
                : customer.status === "Suspended"
                ? "bg-danger-bg text-danger"
                : "bg-band text-muted"
            }`}
          >
            {customer.status}
          </span>
          {customer.status === "Active" && (
            <button
              onClick={() => handleStatusChange("Suspended")}
              className="text-xs px-3 py-1.5 border border-danger-rule text-danger rounded-xs hover:bg-danger-bg cursor-pointer"
            >
              Αναστολή
            </button>
          )}
          {customer.status === "Suspended" && (
            <button
              onClick={() => handleStatusChange("Active")}
              className="text-xs px-3 py-1.5 border border-ok text-ok rounded-xs hover:bg-ok-bg cursor-pointer"
            >
              Ενεργοποίηση
            </button>
          )}
        </div>
      </div>

      {/* Users */}
      <section className="mb-6">
        <h2 className="text-sm font-semibold text-muted mb-3">Χρήστες</h2>
        <div className="overflow-x-auto rounded-xs border border-rule bg-card">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-band border-b">
              <tr>
                <th className="text-left px-4 py-2 font-medium text-muted">Όνομα</th>
                <th className="text-left px-4 py-2 font-medium text-muted">Email</th>
                <th className="text-center px-4 py-2 font-medium text-muted">Ιδιοκτήτης</th>
                <th className="text-left px-4 py-2 font-medium text-muted">Εγγραφή</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {customer.users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-2 text-ink">
                    {u.firstName} {u.lastName}
                  </td>
                  <td className="px-4 py-2 text-muted">{u.email}</td>
                  <td className="px-4 py-2 text-center">
                    {u.isOwner ? (
                      <span className="text-ok text-xs">Ναι</span>
                    ) : (
                      <span className="text-muted text-xs">Όχι</span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-muted">
                    {new Date(u.createdAt).toLocaleDateString("el")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Events */}
      <section className="mb-6">
        <h2 className="text-sm font-semibold text-muted mb-3">
          Εκδηλώσεις ({customer.events.length})
        </h2>
        <div className="overflow-x-auto rounded-xs border border-rule bg-card">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-band border-b">
              <tr>
                <th className="text-left px-4 py-2 font-medium text-muted">Τίτλος</th>
                <th className="text-left px-4 py-2 font-medium text-muted">Τύπος</th>
                <th className="text-center px-4 py-2 font-medium text-muted">Κατάσταση</th>
                <th className="text-left px-4 py-2 font-medium text-muted">Ημ/νία</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {customer.events.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-muted">
                    Δεν υπάρχουν εκδηλώσεις
                  </td>
                </tr>
              ) : (
                customer.events.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-2 text-ink font-medium">{e.title}</td>
                    <td className="px-4 py-2 text-muted">{e.eventType}</td>
                    <td className="px-4 py-2 text-center">
                      <span
                        className={`inline-block text-xs px-2 py-0.5 rounded ${
                          e.status === "Published"
                            ? "bg-ok-bg text-ok"
                            : "bg-band text-muted"
                        }`}
                      >
                        {e.status}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-muted">
                      {e.eventDate
                        ? new Date(e.eventDate).toLocaleDateString("el")
                        : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Subscriptions */}
      <section>
        <h2 className="text-sm font-semibold text-muted mb-3">
          Συνδρομές ({customer.subscriptions.length})
        </h2>
        <div className="overflow-x-auto rounded-xs border border-rule bg-card">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-band border-b">
              <tr>
                <th className="text-left px-4 py-2 font-medium text-muted">Πακέτο</th>
                <th className="text-center px-4 py-2 font-medium text-muted">Κατάσταση</th>
                <th className="text-right px-4 py-2 font-medium text-muted">Ποσό</th>
                <th className="text-left px-4 py-2 font-medium text-muted">Ενεργοποίηση</th>
                <th className="text-left px-4 py-2 font-medium text-muted">Λήξη</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {customer.subscriptions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-muted">
                    Δεν υπάρχουν συνδρομές
                  </td>
                </tr>
              ) : (
                customer.subscriptions.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2 text-ink font-medium">{s.packageName}</td>
                    <td className="px-4 py-2 text-center">
                      <span
                        className={`inline-block text-xs px-2 py-0.5 rounded ${
                          s.status === "Active"
                            ? "bg-ok-bg text-ok"
                            : "bg-band text-muted"
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-right text-muted">
                      {s.paidAmount != null ? `${s.paidAmount.toFixed(2)}€` : "—"}
                    </td>
                    <td className="px-4 py-2 text-muted">
                      {s.activatedAt
                        ? new Date(s.activatedAt).toLocaleDateString("el")
                        : "—"}
                    </td>
                    <td className="px-4 py-2 text-muted">
                      {s.expiresAt
                        ? new Date(s.expiresAt).toLocaleDateString("el")
                        : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
