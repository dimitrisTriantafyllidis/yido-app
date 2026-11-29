"use client";

import Link from "next/link";
import { useState } from "react";
import { api, ApiError, getApiErrorMessage } from "@/lib/api";
import { FormTurnstile, TURNSTILE_ENABLED } from "@/components/auth/form-turnstile";

const EVENT_TYPES = ["Γάμος", "Βάπτιση", "Γενέθλια", "Αρραβώνας", "Εταιρική εκδήλωση", "Άλλο"];

function utm(name: string): string | undefined {
  try {
    return new URLSearchParams(window.location.search).get(name) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Pre-launch waitlist with double opt-in (backlog §2.8). */
export function WaitlistForm() {
  const [email, setEmail] = useState("");
  const [eventType, setEventType] = useState("");
  const [eventMonth, setEventMonth] = useState("");
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileKey, setTurnstileKey] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!acceptPrivacy) {
      setError("Για να συνεχίσετε, αποδεχτείτε την πολιτική απορρήτου.");
      return;
    }
    if (TURNSTILE_ENABLED && !turnstileToken) {
      setError("Ολοκληρώστε τον έλεγχο ασφαλείας.");
      return;
    }
    setBusy(true);
    try {
      await api("/api/v1/waitlist", {
        method: "POST",
        body: JSON.stringify({
          email,
          eventType: eventType || null,
          eventMonth: eventMonth || null,
          acceptPrivacy,
          turnstileToken,
          utmSource: utm("utm_source"),
          utmMedium: utm("utm_medium"),
          utmCampaign: utm("utm_campaign"),
        }),
      });
      setDone(true);
    } catch (err) {
      setTurnstileToken(null);
      setTurnstileKey((k) => k + 1);
      setError(err instanceof ApiError ? getApiErrorMessage(err) : "Κάτι πήγε στραβά. Δοκιμάστε ξανά.");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="rounded-2xl border border-[#EADFCB] bg-white p-6 text-center">
        <p className="font-display text-2xl text-[#1F0F12]">Σχεδόν έτοιμο!</p>
        <p className="mt-2 text-sm text-[#6E5B60]">
          Σας στείλαμε ένα email. Πατήστε τον σύνδεσμο για να επιβεβαιώσετε την εγγραφή σας.
        </p>
      </div>
    );
  }

  const input =
    "h-12 w-full rounded-lg border border-[#EADFCB] bg-white px-4 text-sm text-[#1F0F12] outline-none focus:border-[#4A1221] focus:ring-1 focus:ring-[#4A1221]";

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-[#EADFCB] bg-white p-5 sm:p-6">
      <label htmlFor="waitlist-email" className="sr-only">Email</label>
      <input
        id="waitlist-email"
        type="email"
        required
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Το email σας"
        className={input}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="sr-only" htmlFor="waitlist-type">Είδος εκδήλωσης</label>
        <select id="waitlist-type" value={eventType} onChange={(e) => setEventType(e.target.value)} className={input}>
          <option value="">Είδος εκδήλωσης (προαιρετικό)</option>
          {EVENT_TYPES.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <label className="sr-only" htmlFor="waitlist-month">Μήνας εκδήλωσης</label>
        <input
          id="waitlist-month"
          type="month"
          value={eventMonth}
          onChange={(e) => setEventMonth(e.target.value)}
          className={input}
          aria-describedby="waitlist-month-hint"
        />
      </div>
      <p id="waitlist-month-hint" className="text-xs text-[#6E5B60]">Μήνας εκδήλωσης (προαιρετικό)</p>
      <label className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-relaxed text-[#1F0F12]">
        <input
          type="checkbox"
          checked={acceptPrivacy}
          onChange={(e) => setAcceptPrivacy(e.target.checked)}
          className="mt-0.5 size-[18px] shrink-0 accent-[#4A1221]"
        />
        <span>
          Θέλω να με ενημερώσετε με email όταν ανοίξει το YIDO. Έχω διαβάσει την{" "}
          <Link href="/privacy" target="_blank" className="font-semibold text-[#4A1221] underline">
            πολιτική απορρήτου
          </Link>
          . Μπορώ να διαγραφώ οποτεδήποτε.
        </span>
      </label>
      <FormTurnstile key={turnstileKey} onToken={setTurnstileToken} />
      {error ? <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}
      <button
        type="submit"
        disabled={busy}
        className="h-12 w-full rounded-lg bg-[#4A1221] text-sm font-semibold text-white hover:bg-[#3A0E1A] disabled:opacity-50"
      >
        {busy ? "..." : "Θέλω ενημέρωση"}
      </button>
    </form>
  );
}
