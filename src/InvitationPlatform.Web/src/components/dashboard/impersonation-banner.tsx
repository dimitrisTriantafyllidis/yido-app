"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

/** "Editing as …" banner with minutes left and a stop button (backlog §3). */
export function ImpersonationBanner() {
  const { user, refresh } = useAuth();
  const router = useRouter();
  const [now, setNow] = useState(() => Date.now());
  const impersonation = user?.impersonation;

  useEffect(() => {
    if (!impersonation) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [impersonation]);

  if (!impersonation) return null;

  const minutesLeft = Math.max(0, Math.ceil((new Date(impersonation.expiresAt).getTime() - now) / 60_000));

  const stop = async () => {
    await api(`/api/v1/admin/impersonate/${impersonation.tenantId}?stop=true`, { method: "POST" });
    await refresh();
    router.push(`/admin/customers/${impersonation.tenantId}`);
  };

  return (
    <div role="status" className="sticky top-0 z-[45] flex flex-wrap items-center justify-between gap-2 border-b border-warn bg-warn-bg px-4 py-2 text-sm text-warn">
      <p>
        <strong>Επεξεργασία ως «{impersonation.tenantName}»</strong>
        {" · "}
        {minutesLeft > 0 ? `λήγει σε ${minutesLeft}′` : "έληξε: ανανεώστε τη σελίδα"}
        {impersonation.reason ? <span className="hidden sm:inline"> · {impersonation.reason}</span> : null}
      </p>
      <button type="button" onClick={stop} className="min-h-9 rounded-xs bg-warn px-3 py-1 text-sm font-semibold text-white">
        Τέλος σύνδεσης
      </button>
    </div>
  );
}
