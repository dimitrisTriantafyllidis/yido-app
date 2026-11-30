"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, getApiErrorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { adminButton, adminButtonGhost, adminInput } from "./admin-ui";

/**
 * Start "editing as" a customer (backlog §3). A reason is required and stored in the audit log;
 * the session ends by itself after 60 minutes.
 */
export function ImpersonateButton({ tenantId, tenantName }: { tenantId: string; tenantName: string }) {
  const router = useRouter();
  const { refresh } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api(`/api/v1/admin/impersonate/${tenantId}`, { method: "POST", body: JSON.stringify({ reason }) });
      await refresh();
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? getApiErrorMessage(err) : "Δεν ξεκίνησε η σύνδεση ως πελάτης.");
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className={adminButtonGhost} onClick={() => setOpen(true)}>
        Σύνδεση ως πελάτης
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" role="dialog" aria-modal="true">
          <form onSubmit={start} className="w-full max-w-md space-y-3 rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-gray-900">Σύνδεση ως «{tenantName}»</h2>
            <p className="text-sm text-gray-600">
              Θα βλέπετε και θα αλλάζετε ό,τι βλέπει ο πελάτης, για έως 60 λεπτά. Κάθε αλλαγή καταγράφεται με το
              δικό σας όνομα.
            </p>
            <label htmlFor="impersonation-reason" className="block text-sm font-medium text-gray-700">
              Λόγος (π.χ. αριθμός αιτήματος υποστήριξης)
            </label>
            <textarea
              id="impersonation-reason"
              required
              minLength={10}
              maxLength={300}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className={`${adminInput} w-full`}
            />
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
            <div className="flex justify-end gap-2">
              <button type="button" className={adminButtonGhost} onClick={() => setOpen(false)}>
                Ακύρωση
              </button>
              <button className={adminButton} disabled={busy || reason.trim().length < 10}>
                Έναρξη
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
