"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { Button, Loading, Notice, PageHeader, StatusPill, buttonClass, inputClass, type Tone } from "@/components/atelier/ui";

interface EventSummary {
  id: string;
  title: string;
  eventType: string;
  eventDate: string | null;
  status: string;
  slug: string | null;
  locale: string;
  description: string | null;
  publishedAt: string | null;
  createdAt: string;
  venueCount: number;
  personCount: number;
  guestCount: number;
  confirmedRsvpCount: number;
  packageName: string | null;
}

interface SubscriptionSummary {
  packageName: string;
  packageTier: string;
  status: string;
}

type EventFilter = "all" | "active" | "drafts";

const PAGE_SIZE = 7;

const EVENT_TYPE_LABELS: Record<string, string> = {
  Wedding: "Γάμος",
  Baptism: "Βάπτιση",
  Party: "Πάρτι",
  Engagement: "Αρραβώνας",
  Corporate: "Εταιρική",
  Custom: "Άλλο",
};

const STATUS: Record<string, { label: string; tone: Tone }> = {
  Published: { label: "Δημοσιευμένη", tone: "ok" },
  Draft: { label: "Πρόχειρη", tone: "neutral" },
  Archived: { label: "Αρχειοθετημένη", tone: "neutral" },
};

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const FILTERS = [
  ["all", "Όλες"],
  ["active", "Ενεργές"],
  ["drafts", "Πρόχειρες"],
] as const;

export default function DashboardPage() {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [filter, setFilter] = useState<EventFilter>("all");
  const [page, setPage] = useState(0);
  const [subscriptionLabel, setSubscriptionLabel] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api<EventSummary[]>("/api/v1/events"),
      api<SubscriptionSummary[]>("/api/v1/subscriptions").catch(() => [] as SubscriptionSummary[]),
    ])
      .then(([data, subscriptions]) => {
        if (cancelled) return;
        setEvents(data);
        setSubscriptionLabel(subscriptions.find((s) => s.status === "Active")?.packageName ?? null);
      })
      .catch(() => {
        // empty list shown
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const chooseFilter = (next: EventFilter) => {
    setFilter(next);
    setPage(0);
  };

  const filteredEvents = useMemo(() => {
    if (filter === "active") return events.filter((e) => e.status === "Published");
    if (filter === "drafts") return events.filter((e) => e.status === "Draft");
    return events;
  }, [events, filter]);

  const pageCount = Math.max(1, Math.ceil(filteredEvents.length / PAGE_SIZE));
  const pageEvents = filteredEvents.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

  const stats = useMemo(() => {
    const drafts = events.filter((e) => e.status === "Draft").length;
    const published = events.filter((e) => e.status === "Published").length;
    const totalGuests = events.reduce((sum, e) => sum + (e.guestCount ?? 0), 0);
    const confirmedRsvps = events.reduce((sum, e) => sum + (e.confirmedRsvpCount ?? 0), 0);
    return { drafts, published, totalGuests, confirmedRsvps };
  }, [events]);

  const tenantName = user?.currentTenant?.name ?? "—";
  const firstName = user?.firstName ?? "χρήστη";

  return (
    <main className="mx-auto w-full max-w-[1000px] px-4 pb-16 pt-10 sm:px-6 md:pt-12 lg:px-8">
      <PageHeader
        eyebrow={`Καλώς ήρθες, ${firstName}`}
        title="Οι εκδηλώσεις σας"
        description={
          <>
            Διαχειριστής: <span className="font-semibold text-ink">{tenantName}</span>
            {subscriptionLabel ? <> · {subscriptionLabel} Συνδρομή</> : null}
          </>
        }
        actions={<Button onClick={() => setShowCreate(true)}>Νέα εκδήλωση</Button>}
      />

      {!loading && events.length > 0 ? (
        <p className="mt-8 text-[17px] leading-relaxed">
          {count(events.length, "εκδήλωση", "εκδηλώσεις")}: {count(stats.published, "δημοσιευμένη", "δημοσιευμένες")} και{" "}
          {stats.drafts} σε σχεδίαση. Συνολικά {count(stats.totalGuests, "καλεσμένος", "καλεσμένοι")},{" "}
          {count(stats.confirmedRsvps, "επιβεβαιωμένο RSVP", "επιβεβαιωμένα RSVP")}.
        </p>
      ) : null}

      <section aria-labelledby="events-title" className="mt-10 border-t border-rule">
        <div className="flex flex-wrap items-center justify-between gap-4 py-4">
          <h2 id="events-title" className="font-atelier text-[22px] text-burgundy-deep">
            Λίστα εκδηλώσεων
          </h2>
          <div role="group" aria-label="Φίλτρο εκδηλώσεων" className="flex gap-5">
            {FILTERS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => chooseFilter(key)}
                className={`min-h-11 border-b-2 text-[15px] ${
                  filter === key ? "border-gold font-semibold text-ink" : "border-transparent text-muted hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <Loading />
        ) : filteredEvents.length === 0 ? (
          <div className="border-t border-rule px-5 py-16 text-center">
            <p className="font-atelier text-2xl text-burgundy-deep">Δεν υπάρχουν εκδηλώσεις</p>
            <p className="mt-2 text-[15px] text-muted">
              {filter === "all"
                ? "Δημιουργήστε την πρώτη σας ψηφιακή πρόσκληση."
                : "Δεν βρέθηκαν εκδηλώσεις με αυτό το φίλτρο."}
            </p>
            {filter === "all" ? (
              <Button className="mt-6" onClick={() => setShowCreate(true)}>
                Νέα εκδήλωση
              </Button>
            ) : null}
          </div>
        ) : (
          <ul className="border-t border-rule">
            {pageEvents.map((evt) => (
              <EventRow key={evt.id} event={evt} />
            ))}
          </ul>
        )}

        {!loading && filteredEvents.length > PAGE_SIZE ? (
          <div className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
            <p className="text-muted">
              Εμφάνιση {pageEvents.length} από {filteredEvents.length} εκδηλώσεων
            </p>
            <div className="flex gap-4">
              <Button variant="text" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                Προηγούμενη
              </Button>
              <Button variant="text" disabled={page >= pageCount - 1} onClick={() => setPage((p) => p + 1)}>
                Επόμενη
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      {showCreate ? (
        <CreateEventModal
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            setReloadKey((k) => k + 1);
          }}
        />
      ) : null}
    </main>
  );
}

function EventRow({ event }: { event: EventSummary }) {
  const status = STATUS[event.status] ?? STATUS.Draft;
  const date = event.eventDate
    ? new Date(event.eventDate).toLocaleDateString("el-GR", { day: "numeric", month: "long", year: "numeric" })
    : "Χωρίς ημερομηνία";

  return (
    <li className="grid gap-x-8 gap-y-2 border-b border-rule py-5 md:grid-cols-[1fr_auto] md:items-center">
      <div className="min-w-0">
        <Link
          href={`/dashboard/events/${event.id}`}
          className="font-atelier text-[26px] leading-tight text-burgundy-deep [overflow-wrap:anywhere] hover:text-burgundy hover:underline"
        >
          {event.title}
        </Link>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-muted">
          <span>{EVENT_TYPE_LABELS[event.eventType] ?? event.eventType}</span>
          <span aria-hidden>·</span>
          <span>{date}</span>
          <span aria-hidden>·</span>
          <span>{event.guestCount ?? 0} άτομα</span>
          {event.packageName ? (
            <>
              <span aria-hidden>·</span>
              <span>{event.packageName}</span>
            </>
          ) : null}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <StatusPill tone={status.tone}>{status.label}</StatusPill>
        <Link href={`/dashboard/events/${event.id}/editor`} className={buttonClass("text", "px-0")}>
          Επεξεργασία πρόσκλησης
        </Link>
      </div>
    </li>
  );
}

function CreateEventModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState({
    title: "",
    eventType: "Wedding",
    eventDate: "",
    description: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const update = (field: string, value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      await api("/api/v1/events", {
        method: "POST",
        body: JSON.stringify({
          title: form.title,
          eventType: form.eventType,
          eventDate: form.eventDate || null,
          description: form.description || null,
          locale: "el",
        }),
      });
      onCreated();
    } catch {
      setError("Σφάλμα δημιουργίας. Δοκιμάστε ξανά.");
    } finally {
      setSubmitting(false);
    }
  };

  const eventTypeOptions: Record<string, string> = {
    Wedding: "Γάμος",
    Baptism: "Βάπτιση",
    Party: "Γενέθλια / Πάρτι",
    Engagement: "Αρραβώνας",
    Corporate: "Εταιρική",
    Custom: "Άλλο",
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-event-title"
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto border border-rule bg-card p-5 sm:p-8"
      >
        <div className="mb-6 flex items-center justify-between">
          <h2 id="create-event-title" className="font-atelier text-[28px] text-burgundy-deep">
            Νέα εκδήλωση
          </h2>
          <Button variant="text" onClick={onClose}>
            Κλείσιμο
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {error ? (
            <Notice tone="danger">{error}</Notice>
          ) : null}

          <div>
            <label htmlFor="new-event-title" className="mb-1.5 block text-sm font-medium text-ink">Τίτλος</label>
            <input
              id="new-event-title"
              type="text"
              required
              value={form.title}
              onChange={(e) => update("title", e.target.value)}
              className={inputClass}
              placeholder="π.χ. Γάμος Μαρίας & Γιώργου"
            />
          </div>

          <div>
            <label htmlFor="new-event-type" className="mb-1.5 block text-sm font-medium text-ink">Τύπος εκδήλωσης</label>
            <select
              id="new-event-type"
              value={form.eventType}
              onChange={(e) => update("eventType", e.target.value)}
              className={inputClass}
            >
              {Object.entries(eventTypeOptions).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="new-event-date" className="mb-1.5 block text-sm font-medium text-ink">Ημερομηνία</label>
            <input
              id="new-event-date"
              type="datetime-local"
              value={form.eventDate}
              onChange={(e) => update("eventDate", e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="new-event-description" className="mb-1.5 block text-sm font-medium text-ink">
              Περιγραφή <span className="font-normal text-muted">(προαιρετικό)</span>
            </label>
            <textarea
              id="new-event-description"
              value={form.description}
              onChange={(e) => update("description", e.target.value)}
              rows={3}
              className={inputClass}
              placeholder="Σύντομη περιγραφή..."
            />
          </div>

          <div className="flex gap-3 pt-2">
            <Button variant="outline" className="flex-1" onClick={onClose}>
              Ακύρωση
            </Button>
            <Button type="submit" className="flex-1" disabled={submitting}>
              {submitting ? "Δημιουργία..." : "Δημιουργία"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
