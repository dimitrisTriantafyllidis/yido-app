"use client";

import { useState } from "react";
import { FormTurnstile, TURNSTILE_ENABLED } from "@/components/auth/form-turnstile";
import Link from "next/link";
import { AuthCenteredShell } from "@/components/auth/auth-centered-shell";
import { api, ApiError } from "@/lib/api";
import { inputClass } from "@/components/atelier/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  // Tokens are single-use: a new key remounts the widget for a fresh one after a failed submit.
  const [turnstileKey, setTurnstileKey] = useState(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (TURNSTILE_ENABLED && !turnstileToken) {
      setError("Ολοκληρώστε τον έλεγχο ασφαλείας.");
      return;
    }
    setSubmitting(true);

    try {
      await api("/api/v1/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email, turnstileToken }),
      });
      setSent(true);
    } catch (err) {
      setTurnstileToken(null);
      setTurnstileKey((k) => k + 1);
      if (err instanceof ApiError) {
        setError("Σφάλμα. Δοκιμάστε ξανά.");
      } else {
        setError("Σφάλμα σύνδεσης. Δοκιμάστε ξανά.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (sent) {
    return (
      <AuthCenteredShell>
      <div className="text-center">
        <h1 className="font-atelier text-4xl leading-tight text-burgundy-deep">
          Ελέγξτε το email σας
        </h1>
        <p className="mt-4 text-muted">
          Αν υπάρχει λογαριασμός με αυτό το email, θα λάβετε σύνδεσμο
          επαναφοράς κωδικού.
        </p>
        <Link
          href="/login"
          className="mt-6 inline-block text-sm font-medium text-accent hover:text-accent-hover transition-colors"
        >
          Επιστροφή στη σύνδεση
        </Link>
      </div>
      </AuthCenteredShell>
    );
  }

  return (
    <AuthCenteredShell>
    <>
      <div className="mb-8 text-center">
        <h1 className="font-atelier text-4xl leading-tight text-burgundy-deep">
          Επαναφορά κωδικού
        </h1>
        <p className="mt-2 text-muted">
          Εισάγετε το email σας και θα σας στείλουμε σύνδεσμο επαναφοράς
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 border border-rule bg-card p-6 sm:p-8"
      >
        {error && (
          <div className="rounded-xs bg-destructive-light px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor="email"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
            placeholder="you@example.com"
          />
        </div>

        <FormTurnstile key={turnstileKey} onToken={setTurnstileToken} />

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-xs bg-burgundy text-[15px] font-semibold text-white transition-colors hover:bg-burgundy-deep disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "Αποστολή..." : "Αποστολή συνδέσμου"}
        </button>

        <p className="text-center text-sm text-muted">
          <Link
            href="/login"
            className="font-medium text-accent hover:text-accent-hover transition-colors"
          >
            Επιστροφή στη σύνδεση
          </Link>
        </p>
      </form>
    </>
    </AuthCenteredShell>
  );
}
