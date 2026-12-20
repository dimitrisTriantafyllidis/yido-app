"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { DashboardIcon } from "@/components/dashboard/dashboard-icons";
import { api } from "@/lib/api";
import type { GuestWishItem } from "@/components/invitations/extra-section-config";

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("el-GR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function WishesPage() {
  const params = useParams();
  const eventId = params.id as string;
  const [wishes, setWishes] = useState<GuestWishItem[]>([]);
  const [eventTitle, setEventTitle] = useState("Εκδήλωση");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [wishData, eventData] = await Promise.all([
        api<GuestWishItem[]>(`/api/v1/events/${eventId}/wishes`),
        api<{ title: string }>(`/api/v1/events/${eventId}`).catch(() => null),
      ]);
      setWishes(wishData);
      if (eventData?.title) setEventTitle(eventData.title);
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className="flex flex-col gap-8 px-4 py-8 pb-12 sm:px-6 md:px-12 md:py-10">
      <section className="flex flex-col gap-1.5">
        <nav className="flex flex-wrap items-center gap-1 text-xs">
          <Link href="/dashboard" className="text-muted hover:text-ink">
            Εκδηλώσεις
          </Link>
          <DashboardIcon name="chevron-right" className="size-3 text-muted" />
          <Link href={`/dashboard/events/${eventId}`} className="text-muted hover:text-ink">
            {eventTitle}
          </Link>
          <DashboardIcon name="chevron-right" className="size-3 text-muted" />
          <span className="font-medium text-burgundy">Ευχές</span>
        </nav>
        <h1 className="font-atelier text-4xl leading-tight text-burgundy-deep sm:text-[44px]">Ευχές καλεσμένων</h1>
      </section>

      {loading ? (
        <p className="text-sm text-muted">Φόρτωση…</p>
      ) : wishes.length === 0 ? (
        <p className="text-sm text-muted">Δεν έχουν σταλεί ευχές ακόμα.</p>
      ) : (
        <section className="grid gap-4 md:grid-cols-2">
          {wishes.map((wish, i) => (
            <article
              key={wish.id ?? `${wish.name}-${i}`}
              className="border border-rule bg-card p-5"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold text-ink">{wish.name}</p>
                {wish.createdAt ? (
                  <p className="text-xs text-muted">{formatDate(wish.createdAt)}</p>
                ) : null}
              </div>
              <p className="mt-3 text-sm italic leading-relaxed text-muted">“{wish.message}”</p>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
