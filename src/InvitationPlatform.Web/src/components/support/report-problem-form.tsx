"use client";

import { useState } from "react";
import { api, ApiError, getApiErrorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { FormTurnstile, TURNSTILE_ENABLED } from "@/components/auth/form-turnstile";
import { inputClass } from "@/components/atelier/ui";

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
      <p className="rounded-xs bg-ok-bg px-4 py-3 text-sm text-ok">
        Ευχαριστούμε! Λάβαμε την αναφορά σας και θα σας απαντήσουμε με email.
      </p>
    );
  }

  const input = inputClass;

  return (
    <form onSubmit={submit} className="space-y-3">
      {!signedIn ? (
        <div>
          <label htmlFor="report-email" className="mb-1 block text-sm font-medium text-ink">Email για απάντηση</label>
          <input id="report-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
        </div>
      ) : (
        <p className="text-sm text-muted">Θα σας απαντήσουμε στο {user.email}.</p>
      )}
      <div>
        <label htmlFor="report-message" className="mb-1 block text-sm font-medium text-ink">Τι συνέβη;</label>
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
      {error ? <p className="rounded-xs bg-danger-bg px-4 py-3 text-sm text-danger">{error}</p> : null}
      <p className="text-xs text-muted">Μαζί με το μήνυμα στέλνουμε τη σελίδα από την οποία ήρθατε και τον τύπο του browser σας.</p>
      <button
        type="submit"
        disabled={state === "busy"}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-xs bg-burgundy text-[15px] font-semibold text-white transition-colors hover:bg-burgundy-deep disabled:cursor-not-allowed disabled:opacity-50"
      >
        {state === "busy" ? "Αποστολή..." : "Αποστολή αναφοράς"}
      </button>
    </form>
  );
}
