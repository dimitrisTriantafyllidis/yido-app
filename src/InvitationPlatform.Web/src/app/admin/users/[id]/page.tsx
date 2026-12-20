"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";

interface UserDetail {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  locale: string;
  isSystemAdmin: boolean;
  isDeleted: boolean;
  deletedAt: string | null;
  lockoutEnd: string | null;
  accessFailedCount: number;
  createdAt: string;
  updatedAt: string | null;
  roles: string[];
  tenants: {
    tenantId: string;
    name: string;
    slug: string;
    status: string;
    isOwner: boolean;
    joinedAt: string;
  }[];
}

export default function AdminUserDetailPage() {
  const params = useParams();
  const userId = params.id as string;
  const [user, setUser] = useState<UserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState("");
  const [acting, setActing] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const data = await api<UserDetail>(`/api/v1/admin/users/${userId}`);
      setUser(data);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  async function handleAction(action: "softDelete" | "restore" | "unlock") {
    setActionError("");
    setActing(true);
    try {
      await api(`/api/v1/admin/users/${userId}/status`, {
        method: "PUT",
        body: JSON.stringify({ action }),
      });
      await fetchData();
    } catch {
      setActionError("Η ενέργεια απέτυχε. Δοκιμάστε ξανά.");
    } finally {
      setActing(false);
    }
  }

  if (loading) return <div className="text-muted">Φόρτωση...</div>;
  if (!user) return <div className="text-danger">Δεν βρέθηκε ο χρήστης</div>;

  const isLocked =
    !!user.lockoutEnd && new Date(user.lockoutEnd) > new Date();

  return (
    <div className="max-w-5xl">
      <div className="mb-6">
        <Link href="/admin/users" className="text-sm text-burgundy hover:underline">
          &larr; Πίσω στους χρήστες
        </Link>
      </div>

      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="font-atelier text-[30px] leading-tight text-burgundy-deep">
            {user.firstName} {user.lastName}
          </h1>
          <p className="text-sm text-muted">
            {user.email} &middot; {new Date(user.createdAt).toLocaleDateString("el")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {user.isSystemAdmin && (
            <span className="text-xs px-2 py-1 rounded bg-burgundy/10 text-burgundy">
              System Admin
            </span>
          )}
          <span
            className={`text-xs px-2 py-1 rounded ${
              user.isDeleted
                ? "bg-band text-muted"
                : isLocked
                ? "bg-danger-bg text-danger"
                : "bg-ok-bg text-ok"
            }`}
          >
            {user.isDeleted ? "Διαγραμμένος" : isLocked ? "Κλειδωμένος" : "Ενεργός"}
          </span>
        </div>
      </div>

      {actionError && (
        <div className="mb-4 rounded-xs bg-danger-bg px-4 py-3 text-sm text-danger">
          {actionError}
        </div>
      )}

      <div className="flex flex-wrap gap-2 mb-8">
        {!user.isDeleted && !user.isSystemAdmin && (
          <button
            type="button"
            disabled={acting}
            onClick={() => handleAction("softDelete")}
            className="px-3 py-1.5 text-sm border border-danger-rule text-danger rounded-xs hover:bg-danger-bg disabled:opacity-50 cursor-pointer"
          >
            Soft delete
          </button>
        )}
        {user.isDeleted && (
          <button
            type="button"
            disabled={acting}
            onClick={() => handleAction("restore")}
            className="px-3 py-1.5 text-sm border border-rule text-muted rounded-xs hover:bg-band disabled:opacity-50 cursor-pointer"
          >
            Επαναφορά
          </button>
        )}
        {isLocked && (
          <button
            type="button"
            disabled={acting}
            onClick={() => handleAction("unlock")}
            className="px-3 py-1.5 text-sm border border-rule text-muted rounded-xs hover:bg-band disabled:opacity-50 cursor-pointer"
          >
            Ξεκλείδωμα
          </button>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-2 mb-8">
        <section className="bg-card border border-rule rounded-xs p-4">
          <h2 className="text-sm font-semibold text-ink mb-3">Προφίλ</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Locale</dt>
              <dd className="text-ink">{user.locale}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Failed logins</dt>
              <dd className="text-ink">{user.accessFailedCount}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Lockout end</dt>
              <dd className="text-ink">
                {user.lockoutEnd
                  ? new Date(user.lockoutEnd).toLocaleString("el")
                  : "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Deleted at</dt>
              <dd className="text-ink">
                {user.deletedAt
                  ? new Date(user.deletedAt).toLocaleString("el")
                  : "—"}
              </dd>
            </div>
          </dl>
        </section>

        <section className="bg-card border border-rule rounded-xs p-4">
          <h2 className="text-sm font-semibold text-ink mb-3">Ρόλοι Identity</h2>
          {user.roles.length === 0 ? (
            <p className="text-sm text-muted">Κανένας ρόλος</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {user.roles.map((role) => (
                <li
                  key={role}
                  className="text-xs px-2 py-1 rounded bg-band text-muted"
                >
                  {role}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="overflow-hidden rounded-xs border border-rule bg-card">
        <div className="border-b border-rule px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Συνδεδεμένοι tenants</h2>
        </div>
        {user.tenants.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted">Κανένας tenant</p>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="bg-band border-b border-rule">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-muted">Όνομα</th>
                <th className="text-left px-4 py-3 font-medium text-muted">Slug</th>
                <th className="text-center px-4 py-3 font-medium text-muted">Κατάσταση</th>
                <th className="text-center px-4 py-3 font-medium text-muted">Owner</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {user.tenants.map((t) => (
                <tr key={t.tenantId}>
                  <td className="px-4 py-3 text-ink">{t.name}</td>
                  <td className="px-4 py-3 text-muted">{t.slug}</td>
                  <td className="px-4 py-3 text-center text-muted">{t.status}</td>
                  <td className="px-4 py-3 text-center text-muted">
                    {t.isOwner ? "Ναι" : "Όχι"}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/customers/${t.tenantId}`}
                      className="text-xs text-burgundy hover:underline"
                    >
                      Πελάτης
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </section>
    </div>
  );
}
