"use client";

import { useState } from "react";
import { api, ApiError, getApiErrorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { FormTurnstile, TURNSTILE_ENABLED } from "@/components/auth/form-turnstile";

/**
 * "Report a problem" (backlog §3). Signed-in customers send their account automatically; the page
 * and event they came from are attached so support can see what they saw.
 */
export function ReportProblemForm({ fromPage, eventId }: { fromPage?: string; eventId?: string }) {
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileKey, setTurnstileKey] = useState(0);
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");
  const signedIn = !!user;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!signedIn && TURNSTILE_ENABLED && !turnstileToken) {
      setError("Ολοκληρώστε τον έλεγχο ασφαλείας.");
      return;
    }
    setState("busy");
    try {
      await api("/api/v1/support/report", {
        method: "POST",
        body: JSON.stringify({
          email: signedIn ? null : email,
          message,
          eventId: eventId ?? null,
          pageUrl: fromPage ?? (typeof document !== "undefined" ? document.referrer || window.location.href : null),
          turnstileToken,
        }),
      });
      setState("done");
    } catch (err) {
      setTurnstileToken(null);
      setTurnstileKey((k) => k + 1);
      setError(err instanceof ApiError ? getApiErrorMessage(err) : "Η αποστολή απέτυχε. Δοκιμάστε ξανά.");
      setState("idle");
    }
  };

  if (state === "done") {
    return (
      <p className="rounded-lg bg-[#E3F3EA] px-4 py-3 text-sm text-[#1B5E3A]">
        Ευχαριστούμε! Λάβαμε την αναφορά σας και θα σας απαντήσουμε με email.
      </p>
    );
  }

  const input =
    "w-full rounded-lg border border-[#EADFCB] bg-white px-4 py-3 text-sm text-[#1F0F12] outline-none focus:border-[#4A1221] focus:ring-1 focus:ring-[#4A1221]";

  return (
    <form onSubmit={submit} className="space-y-3">
      {!signedIn ? (
        <div>
          <label htmlFor="report-email" className="mb-1 block text-sm font-medium text-[#1F0F12]">Email για απάντηση</label>
          <input id="report-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
        </div>
      ) : (
        <p className="text-sm text-[#6E5B60]">Θα σας απαντήσουμε στο {user.email}.</p>
      )}
      <div>
        <label htmlFor="report-message" className="mb-1 block text-sm font-medium text-[#1F0F12]">Τι συνέβη;</label>
        <textarea
          id="report-message"
          required
          minLength={10}
          maxLength={4000}
          rows={5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Περιγράψτε τι κάνατε, τι περιμένατε και τι έγινε."
          className={input}
        />
      </div>
      {!signedIn ? <FormTurnstile key={turnstileKey} onToken={setTurnstileToken} /> : null}
      {error ? <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}
      <p className="text-xs text-[#6E5B60]">Μαζί με το μήνυμα στέλνουμε τη σελίδα από την οποία ήρθατε και τον τύπο του browser σας.</p>
      <button
        type="submit"
        disabled={state === "busy"}
        className="h-12 w-full rounded-lg bg-[#4A1221] text-sm font-semibold text-white hover:bg-[#3A0E1A] disabled:opacity-50"
      >
        {state === "busy" ? "Αποστολή..." : "Αποστολή αναφοράς"}
      </button>
    </form>
  );
}
