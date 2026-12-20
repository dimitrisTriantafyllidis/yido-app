"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { EventManageSections } from "@/components/dashboard/event-manage-sections";
import { Button, LedgerSection, Loading, Notice, ProgressBar, StatusPill, WaxSeal, buttonClass } from "@/components/atelier/ui";
import { api, ApiError, getApiErrorMessage } from "@/lib/api";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000";
const PUBLIC_BASE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

interface Venue {
  id: string;
  name: string;
  venueType: string;
  address: string | null;
  city: string | null;
  googleMapsUrl: string | null;
  time: string | null;
  notes: string | null;
  sortOrder: number;
}

interface Person {
  id: string;
  role: string;
  displayName: string;
  side: string | null;
  sortOrder: number;
  photoUrl: string | null;
}

interface EventDetail {
  id: string;
  title: string;
  eventType: string;
  eventDate: string | null;
  eventEndDate: string | null;
  status: string;
  slug: string | null;
  locale: string;
  coverImageUrl: string | null;
  description: string | null;
  publishedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  venues: Venue[];
  persons: Person[];
}

interface RsvpStats {
  totalGuests: number;
  confirmed: number;
  declined: number;
  pending: number;
}

interface PackageState {
  name: string | null;
  tier: string | null;
  maxPeople: number | null;
  expiresAt: string | null;
}

interface Overview {
  event: EventDetail;
  stats: RsvpStats | null;
  peopleInvited: number;
  hasInvitation: boolean;
  pkg: PackageState;
}

const EVENT_TYPE_LABELS: Record<string, string> = {
  Wedding: "Γάμος",
  Baptism: "Βάπτιση",
  Party: "Γενέθλια / Πάρτι",
  Engagement: "Αρραβώνας",
  Corporate: "Εταιρική",
  Custom: "Άλλο",
};

const LOCALE_LABELS: Record<string, string> = {
  el: "Ελληνικά",
  en: "English",
};

const VENUE_TYPE_LABELS: Record<string, string> = {
  Church: "Εκκλησία",
  Reception: "Δεξίωση",
  Ceremony: "Τελετή",
  Party: "Πάρτι",
  Custom: "Άλλο",
};

const PERSON_ROLE_LABELS: Record<string, string> = {
  Bride: "Νύφη",
  Groom: "Γαμπρός",
  Father: "Πατέρας",
  Mother: "Μητέρα",
  BestMan: "Κουμπάρος",
  MaidOfHonor: "Κουμπάρα",
  Godparent: "Νονός/Νονά",
  Sponsor: "Ανάδοχος",
  Organizer: "Οργανωτής",
  Custom: "Άλλο",
};

const STATUS: Record<string, { label: string; tone: "ok" | "neutral" }> = {
  Published: { label: "Δημοσιευμένη", tone: "ok" },
  Draft: { label: "Πρόχειρη", tone: "neutral" },
  Archived: { label: "Αρχειοθετημένη", tone: "neutral" },
};

const NEXT_TIER: Record<string, string | undefined> = { Free: "Silver", Silver: "Gold", Gold: "Platinum" };

/** Guest photo uploads are hidden at launch; matches the API setting Media:GuestUploadsEnabled. */
const GUEST_UPLOADS_ENABLED = process.env.NEXT_PUBLIC_GUEST_UPLOADS_ENABLED === "true";

/** Everything the overview shows, from the existing endpoints. Optional parts fall back to null. */
async function loadOverview(eventId: string): Promise<Overview> {
  const [event, stats, guests, features, subscription, hasInvitation] = await Promise.all([
    api<EventDetail>(`/api/v1/events/${eventId}`),
    api<RsvpStats>(`/api/v1/events/${eventId}/rsvps/statistics`).catch(() => null),
    api<{ allowedPlusOnes: number }[]>(`/api/v1/events/${eventId}/guests`).catch(() => [] as { allowedPlusOnes: number }[]),
    api<{ packageTier: string | null; packageName: string | null; features: Record<string, { integerValue: number | null }> }>(
      `/api/v1/subscriptions/event/${eventId}/features`
    ).catch(() => null),
    api<{ expiresAt: string | null }>(`/api/v1/subscriptions/event/${eventId}`).catch(() => null),
    api(`/api/v1/events/${eventId}/invitation`).then(
      () => true,
      () => false
    ),
  ]);
  // Same count the API enforces: each guest plus the companions they may bring.
  const peopleInvited = guests.reduce((sum, g) => sum + 1 + Math.max(0, g.allowedPlusOnes ?? 0), 0);
  const maxPeople = features?.features?.max_guests?.integerValue ?? null;
  return {
    event,
    stats,
    peopleInvited,
    hasInvitation,
    pkg: {
      name: features?.packageName ?? null,
      tier: features?.packageTier ?? null,
      maxPeople: maxPeople === -1 ? null : maxPeople,
      expiresAt: subscription?.expiresAt ?? event.expiresAt,
    },
  };
}

function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const day = new Date(iso);
  day.setHours(0, 0, 0, 0);
  return Math.round((day.getTime() - start.getTime()) / 86_400_000);
}

function countdown(days: number | null): string | null {
  if (days === null) return null;
  if (days > 1) return `σε ${days} ημέρες`;
  if (days === 1) return "αύριο";
  if (days === 0) return "σήμερα";
  return null;
}

/** "Μαρία & Γιώργος" → "Μ&Γ"; otherwise the first letter. */
function monogram(title: string): string {
  const parts = title.split("&").map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) return `${parts[0].charAt(0)}&${parts[1].charAt(0)}`;
  return title.trim().charAt(0).toUpperCase() || "Y";
}

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString("el-GR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export default function EventDetailPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = params.id as string;
  const [data, setData] = useState<Overview | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [publishError, setPublishError] = useState("");
  const [publishSlug, setPublishSlug] = useState<string | null>(null);
  const [showManage, setShowManage] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadOverview(eventId).then(
      (overview) => {
        if (!cancelled) setData(overview);
      },
      () => {
        if (!cancelled) router.push("/dashboard");
      }
    );
    return () => {
      cancelled = true;
    };
  }, [eventId, reloadKey, router]);

  const reload = () => setReloadKey((k) => k + 1);

  const handlePublish = async () => {
    setPublishError("");
    setPublishSlug(null);
    try {
      try {
        await api(`/api/v1/events/${eventId}/invitation`);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          router.push(`/dashboard/events/${eventId}/editor`);
          return;
        }
        throw err;
      }
      const result = await api<{ slug: string }>(`/api/v1/events/${eventId}/invitation/publish`, { method: "POST" });
      setPublishSlug(result.slug);
      reload();
    } catch (err) {
      if (err instanceof ApiError) {
        setPublishError(getApiErrorMessage(err, "Η δημοσίευση απέτυχε. Επιλέξτε πρότυπο στον επεξεργαστή πρώτα."));
      } else {
        setPublishError("Η δημοσίευση απέτυχε.");
      }
    }
  };

  const handleDelete = async () => {
    if (!confirm("Είστε σίγουροι ότι θέλετε να διαγράψετε αυτή την εκδήλωση;")) return;
    await api(`/api/v1/events/${eventId}`, { method: "DELETE" });
    router.push("/dashboard");
  };

  const downloadQr = async (target: "invitation" | "upload") => {
    try {
      const qs = target === "upload" ? "?target=upload" : "";
      const res = await fetch(`${API_BASE}/api/v1/events/${eventId}/qr${qs}`, { credentials: "include" });
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = target === "upload" ? "guest-upload-qr.png" : "invitation-qr.png";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      alert(
        target === "upload"
          ? "QR φωτογραφιών: απαιτεί Video ή add-on φωτογραφιών καλεσμένων."
          : "Δεν ήταν δυνατή η λήψη QR (απαιτείται πακέτο με qr_code)."
      );
    }
  };

  if (!data) return <Loading />;

  const { event, stats, pkg, peopleInvited, hasInvitation } = data;
  const status = STATUS[event.status] ?? STATUS.Draft;
  const slug = publishSlug ?? event.slug;
  const publicUrl = slug ? `${PUBLIC_BASE.replace(/\/$/, "")}/e/${slug}` : null;
  const published = event.status === "Published";
  const venues = [...event.venues].sort((a, b) => a.sortOrder - b.sortOrder);
  const when = countdown(daysUntil(event.eventDate));
  const subtitle = [event.eventDate ? longDate(event.eventDate) : null, venues[0]?.name].filter(Boolean).join(", ");
  const nextTier = pkg.tier ? NEXT_TIER[pkg.tier] : undefined;

  const copyLink = async () => {
    if (!publicUrl) return;
    await navigator.clipboard.writeText(publicUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  const confirmed = stats?.confirmed ?? 0;
  const declined = stats?.declined ?? 0;
  const pending = stats?.pending ?? 0;
  const textLink = buttonClass("text", "min-h-0 px-0");

  return (
    <main className="mx-auto w-full max-w-[1000px] px-4 pb-16 pt-10 sm:px-6 md:pt-12 lg:px-8">
      <header className="mb-9 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-3 text-sm text-muted">
            <span>{EVENT_TYPE_LABELS[event.eventType] ?? event.eventType}</span>
            <StatusPill tone={status.tone}>{status.label}</StatusPill>
          </div>
          <h1 className="font-atelier text-[40px] leading-[1.05] text-burgundy-deep [overflow-wrap:anywhere] sm:text-[58px]">
            {event.title}
          </h1>
          {subtitle ? <p className="mt-2.5 text-[17px] text-muted">{subtitle}</p> : null}
        </div>
        {when ? <p className="font-atelier text-[26px] italic text-burgundy">{when}</p> : null}
      </header>

      {!published ? (
        <section
          aria-labelledby="publish-title"
          className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-4 border border-rule bg-card px-5 py-5 sm:px-6"
        >
          <WaxSeal text={monogram(event.title)} />
          <div className="min-w-0 flex-[1_1_260px]">
            <h2 id="publish-title" className="text-[17px] font-semibold">
              Η πρόσκληση δεν έχει δημοσιευτεί ακόμα
            </h2>
            <p className="mt-0.5 text-[15px] text-muted">Μόλις τη δημοσιεύσετε, ο σύνδεσμος ανοίγει για τους καλεσμένους.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="outline"
              href={slug ? `/e/${slug}` : `/dashboard/events/${eventId}/editor`}
              target={slug ? "_blank" : undefined}
            >
              Προεπισκόπηση
            </Button>
            <Button onClick={handlePublish}>Δημοσίευση πρόσκλησης</Button>
          </div>
        </section>
      ) : null}

      {publishError ? (
        <Notice tone="danger" className="mb-3">
          {publishError}{" "}
          <Link href={`/dashboard/events/${eventId}/editor`} className="font-semibold underline">
            Άνοιγμα επεξεργαστή
          </Link>
        </Notice>
      ) : null}
      {publishSlug ? (
        <Notice tone="ok" className="mb-3">
          Δημοσιεύτηκε:{" "}
          <Link href={`/e/${publishSlug}`} target="_blank" className="font-semibold underline">
            /e/{publishSlug}
          </Link>
        </Notice>
      ) : null}

      <LedgerSection id="next-steps" label="Τα επόμενα βήματα" className="mt-6">
        <ul className="flex flex-col gap-3 text-base leading-normal">
          <StepRow
            done={hasInvitation || published}
            label="Πρότυπο και κείμενο"
            action={<Link href={`/dashboard/events/${eventId}/editor`}>Επιλογή προτύπου</Link>}
          />
          <StepRow
            done={venues.length > 0}
            label={venues.length > 0 ? `Τοποθεσίες: ${venues.map((v) => v.name).join(", ")}` : "Τοποθεσίες"}
            action={
              <button type="button" onClick={() => setShowManage(true)}>
                Προσθήκη τοποθεσίας
              </button>
            }
          />
          <StepRow
            done={(stats?.totalGuests ?? 0) > 0}
            label={(stats?.totalGuests ?? 0) > 0 ? `Καλεσμένοι: ${stats?.totalGuests}` : "Λίστα καλεσμένων"}
            action={<Link href={`/dashboard/events/${eventId}/guests`}>Εισαγωγή καλεσμένων</Link>}
          />
          <StepRow
            done={false}
            label="Αποστολή συνδέσμου"
            action={
              publicUrl && published ? (
                <button type="button" onClick={copyLink} aria-live="polite">
                  {copied ? "Αντιγράφηκε" : "Αντιγραφή συνδέσμου"}
                </button>
              ) : null
            }
            pendingText="Μετά τη δημοσίευση"
          />
        </ul>
      </LedgerSection>

      <LedgerSection id="answers" label="Απαντήσεις">
        <p className="mb-3.5 text-[17px] leading-relaxed">
          {confirmed} έρχονται, {declined} δεν μπορούν και {pending} από τους {stats?.totalGuests ?? 0} καλεσμένους δεν έχουν
          απαντήσει ακόμα.
        </p>
        <div
          role="img"
          aria-label={`${confirmed} έρχονται, ${declined} δεν μπορούν, ${pending} δεν έχουν απαντήσει`}
          className="flex h-2.5 bg-band"
        >
          <div className="bg-burgundy" style={{ flexGrow: confirmed }} />
          <div className="bg-leader" style={{ flexGrow: declined }} />
          <div style={{ flexGrow: confirmed + declined + pending === 0 ? 1 : pending }} />
        </div>
        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
          <Link href={`/dashboard/events/${eventId}/rsvps`} className={textLink}>
            Όλες οι απαντήσεις
          </Link>
          <Link href={`/dashboard/events/${eventId}/wishes`} className={textLink}>
            Ευχές
          </Link>
        </p>
      </LedgerSection>

      <LedgerSection id="package" label="Πακέτο">
        <p className="mb-3 text-[17px] leading-relaxed">
          {pkg.name ?? "Δεν υπάρχει ενεργό πακέτο"}
          {pkg.maxPeople !== null ? `, ${peopleInvited} από ${pkg.maxPeople} άτομα.` : `, ${peopleInvited} άτομα.`}
          {pkg.expiresAt
            ? ` Η πρόσκληση μένει ενεργή έως ${new Date(pkg.expiresAt).toLocaleDateString("el-GR", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}.`
            : null}
        </p>
        {pkg.maxPeople !== null ? (
          <ProgressBar
            value={peopleInvited}
            max={pkg.maxPeople}
            label={`${peopleInvited} από ${pkg.maxPeople} άτομα`}
            className="mb-3 max-w-md"
          />
        ) : null}
        <p className="text-[15px]">
          <Link href={`/dashboard/events/${eventId}/pricing`} className={textLink}>
            {!pkg.tier ? "Επιλογή πακέτου" : nextTier ? `Αναβάθμιση σε ${nextTier}` : "Λεπτομέρειες πακέτου"}
          </Link>
        </p>
      </LedgerSection>

      <LedgerSection id="details" label="Λεπτομέρειες">
        <dl className="flex flex-col gap-3 text-[15px]">
          <DetailRow label="Γλώσσα" value={LOCALE_LABELS[event.locale] ?? event.locale} />
          <DetailRow
            label="Ψηφιακός σύνδεσμος"
            value={
              publicUrl ? (
                <a
                  href={publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-burgundy underline [overflow-wrap:anywhere]"
                >
                  {publicUrl.replace(/^https?:\/\//, "")}
                </a>
              ) : (
                <span className="text-muted">Δεν έχει δημοσιευτεί ακόμα</span>
              )
            }
          />
          <DetailRow
            label="Τοποθεσίες"
            value={
              venues.length ? venues.map((v) => VENUE_TYPE_LABELS[v.venueType] ?? v.venueType).join(", ") : "Καμία καταχωρημένη"
            }
          />
          <DetailRow
            label="Πρόσωπα"
            value={
              event.persons.length
                ? event.persons.map((p) => `${p.displayName} (${PERSON_ROLE_LABELS[p.role] ?? p.role})`).join(", ")
                : "Κανένα καταχωρημένο"
            }
          />
        </dl>
        {event.description ? (
          <p className="mt-5 whitespace-pre-wrap text-[15px] leading-relaxed text-muted">{event.description}</p>
        ) : null}
        <button
          type="button"
          onClick={() => setShowManage((v) => !v)}
          aria-expanded={showManage}
          className={buttonClass("text", "mt-4 px-0")}
        >
          {showManage ? "Απόκρυψη διαχείρισης τοποθεσιών & προσώπων" : "Διαχείριση τοποθεσιών & προσώπων"}
        </button>
        {showManage ? <EventManageSections eventId={eventId} event={event} onUpdated={reload} /> : null}
      </LedgerSection>

      <LedgerSection id="tools" label="Εργαλεία">
        <div className="flex flex-wrap gap-3">
          {slug ? (
            <>
              <Button variant="outline" href={`/e/${slug}`} target="_blank">
                Προβολή πρόσκλησης
              </Button>
              <Button variant="outline" onClick={() => downloadQr("invitation")}>
                QR πρόσκλησης
              </Button>
              {GUEST_UPLOADS_ENABLED ? (
                <Button variant="outline" onClick={() => downloadQr("upload")}>
                  QR φωτογραφιών
                </Button>
              ) : null}
            </>
          ) : null}
          <Button variant="outline" href={`/dashboard/events/${eventId}/gallery`}>
            Γκαλερί
          </Button>
        </div>
        <button
          type="button"
          onClick={handleDelete}
          className="mt-6 min-h-11 text-[15px] font-semibold text-danger underline underline-offset-4"
        >
          Διαγραφή εκδήλωσης
        </button>
      </LedgerSection>
    </main>
  );
}

/** One "next step" with a dotted leader; a finished step reads "Ολοκληρώθηκε" instead of an action. */
function StepRow({
  done,
  label,
  action,
  pendingText,
}: {
  done: boolean;
  label: string;
  action: ReactNode;
  pendingText?: string;
}) {
  return (
    <li className={`flex items-baseline ${done ? "text-muted" : "font-semibold"}`}>
      <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
      <span aria-hidden className="leader" />
      <span className="shrink-0 text-right">
        {done ? (
          "Ολοκληρώθηκε"
        ) : action ? (
          <span className="text-burgundy underline decoration-gold underline-offset-4 hover:decoration-burgundy [&>button]:font-semibold">
            {action}
          </span>
        ) : (
          <span className="font-normal text-muted">{pendingText}</span>
        )}
      </span>
    </li>
  );
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-2">
      <dt className="text-muted">{label}</dt>
      <span aria-hidden className="leader hidden sm:block" />
      <dd className="min-w-0 font-medium sm:text-right">{value}</dd>
    </div>
  );
}
