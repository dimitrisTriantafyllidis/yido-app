"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { AdminPageTitle, AdminPager, adminButton, adminButtonGhost, formatDateTime } from "@/components/admin/admin-ui";

interface QueueItem {
  id: string;
  tenantName: string;
  eventTitle: string;
  originalFileName: string;
  mediaType: string;
  isFlagged: boolean;
  isGuestUpload: boolean;
  guestDisplayName: string | null;
  createdAt: string;
  url: string;
  thumbnailUrl: string | null;
}

/** Media moderation queue (backlog §3): flagged images and unreviewed guest uploads. */
export default function AdminModerationPage() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: QueueItem[]; total: number; pageSize: number } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api<{ items: QueueItem[]; total: number; pageSize: number }>(`/api/v1/admin/media/moderation?page=${page}`)
      .then((r) => !cancelled && setData(r));
    return () => {
      cancelled = true;
    };
  }, [page, version]);

  const decide = useCallback(async (id: string, keepHidden: boolean) => {
    setBusy(id);
    try {
      await api(`/api/v1/admin/media/${id}/moderate`, { method: "POST", body: JSON.stringify({ keepFlagged: keepHidden }) });
      setVersion((v) => v + 1);
    } finally {
      setBusy(null);
    }
  }, []);

  return (
    <div className="max-w-7xl">
      <AdminPageTitle title="Έλεγχος φωτογραφιών">
        <span className="text-sm text-gray-500">{data ? `${data.total} σε αναμονή` : ""}</span>
      </AdminPageTitle>
      <p className="mb-4 text-sm text-gray-500">
        Φωτογραφίες που επισημάνθηκαν και φωτογραφίες καλεσμένων που δεν έχουν ελεγχθεί. Όσες μένουν κρυφές δεν
        εμφανίζονται στην πρόσκληση.
      </p>

      {!data ? (
        <p className="text-gray-400">Φόρτωση...</p>
      ) : data.items.length === 0 ? (
        <p className="rounded-lg border border-gray-200 bg-white px-4 py-8 text-center text-gray-400">
          Δεν υπάρχει τίποτα για έλεγχο.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {data.items.map((m) => (
            <article key={m.id} className="overflow-hidden rounded-lg border border-gray-200 bg-white">
              <a href={m.url} target="_blank" rel="noopener noreferrer" className="block aspect-[4/3] bg-gray-100">
                {/* eslint-disable-next-line @next/next/no-img-element -- media served by the API/CDN */}
                <img src={m.thumbnailUrl ?? m.url} alt={m.originalFileName} className="size-full object-cover" loading="lazy" />
              </a>
              <div className="space-y-1 p-3 text-xs text-gray-600">
                <div className="flex flex-wrap gap-1">
                  {m.isFlagged ? <span className="rounded bg-red-50 px-1.5 py-0.5 font-medium text-red-700">Επισημασμένη</span> : null}
                  {m.isGuestUpload ? <span className="rounded bg-blue-50 px-1.5 py-0.5 font-medium text-blue-700">Καλεσμένος</span> : null}
                </div>
                <p className="font-medium text-gray-900">{m.tenantName}</p>
                <p>{m.eventTitle}</p>
                <p>{m.guestDisplayName ? `Από: ${m.guestDisplayName} · ` : ""}{formatDateTime(m.createdAt)}</p>
                <div className="flex gap-2 pt-2">
                  <button className={`${adminButton} flex-1`} disabled={busy === m.id} onClick={() => decide(m.id, false)}>
                    Εντάξει
                  </button>
                  <button className={`${adminButtonGhost} flex-1 text-red-700`} disabled={busy === m.id} onClick={() => decide(m.id, true)}>
                    Κρυφή
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      {data ? <AdminPager page={page} total={data.total} pageSize={data.pageSize} onPage={setPage} /> : null}
    </div>
  );
}
