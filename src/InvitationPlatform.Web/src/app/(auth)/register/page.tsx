"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LandingLogo } from "@/components/landing/landing-logo";
import { AuthEyeIcon } from "@/components/auth/auth-eye-icon";
import { useAuth } from "@/lib/auth-context";
import { ApiError, getApiErrorMessage, getApiFieldErrors } from "@/lib/api";
import { FormTurnstile, TURNSTILE_ENABLED } from "@/components/auth/form-turnstile";
import { readFirstTouchUtm } from "@/lib/utm";
import { inputClass } from "@/components/atelier/ui";

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    confirmPassword: "",
    organizationName: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [verifyEmailSent, setVerifyEmailSent] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  // Tokens are single-use: a new key remounts the widget for a fresh one after a failed submit.
  const [turnstileKey, setTurnstileKey] = useState(0);

  const update = (field: string, value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setFieldErrors([]);

    if (form.password !== form.confirmPassword) {
      setError("Οι κωδικοί δεν ταιριάζουν.");
      return;
    }
    if (!acceptTerms) {
      setError("Για να συνεχίσετε, αποδεχτείτε τους όρους χρήσης και την πολιτική απορρήτου.");
      return;
    }
    if (TURNSTILE_ENABLED && !turnstileToken) {
      setError("Ολοκληρώστε τον έλεγχο ασφαλείας.");
      return;
    }

    setSubmitting(true);

    try {
      const result = await register({
        email: form.email,
        password: form.password,
        firstName: form.firstName,
        lastName: form.lastName,
        organizationName: form.organizationName || undefined,
        locale: "el",
        acceptTerms,
        turnstileToken: turnstileToken ?? undefined,
        ...readFirstTouchUtm(),
      });
      if (result === "verify") {
        setVerifyEmailSent(true);
        return;
      }
      router.push("/dashboard");
    } catch (err) {
      setTurnstileToken(null);
      setTurnstileKey((k) => k + 1);
      if (err instanceof ApiError) {
        setError(getApiErrorMessage(err, "Σφάλμα εγγραφής. Δοκιμάστε ξανά."));
        setFieldErrors(getApiFieldErrors(err));
      } else {
        setError("Σφάλμα εγγραφής. Δοκιμάστε ξανά.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (verifyEmailSent) {
    return (
      <div className="w-full max-w-[480px] bg-card px-5 py-8 text-center sm:px-10">
        <div className="mb-6 flex justify-center">
          <LandingLogo href="/" size="lg" />
        </div>
        <h1 className="font-atelier text-4xl leading-tight text-burgundy-deep">Ελέγξτε το email σας</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Στείλαμε έναν σύνδεσμο επιβεβαίωσης στο <span className="font-semibold text-ink">{form.email}</span>.
          Ανοίξτε τον για να ενεργοποιήσετε τον λογαριασμό σας και μετά συνδεθείτε.
        </p>
        <Link
          href="/login"
          className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xs bg-burgundy text-[15px] font-semibold text-white transition-colors hover:bg-burgundy-deep"
        >
          Σύνδεση
        </Link>
      </div>
    );
  }


  return (
    <div className="w-full max-w-[480px] bg-card px-5 py-6 sm:px-10 sm:py-8">
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <LandingLogo href="/" size="lg" />
        <div className="space-y-1">
          <h1 className="font-atelier text-4xl leading-tight text-burgundy-deep">Δημιουργία λογαριασμού</h1>
          <p className="text-sm text-muted">Ξεκινήστε δωρεάν σε λίγα λεπτά</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div className="rounded-xs bg-danger-bg px-4 py-3 text-sm text-danger">
            <p>{error}</p>
            {fieldErrors.length > 0 ? (
              <ul className="mt-1 list-disc pl-4">
                {fieldErrors.map((fieldError, i) => (
                  <li key={i}>{fieldError}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="firstName" className="block text-sm font-medium text-ink">
              Όνομα
            </label>
            <input
              id="firstName"
              type="text"
              required
              autoComplete="given-name"
              value={form.firstName}
              onChange={(e) => update("firstName", e.target.value)}
              className={inputClass}
              placeholder="Μαρία"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="lastName" className="block text-sm font-medium text-ink">
              Επώνυμο
            </label>
            <input
              id="lastName"
              type="text"
              required
              autoComplete="family-name"
              value={form.lastName}
              onChange={(e) => update("lastName", e.target.value)}
              className={inputClass}
              placeholder="Παπαδοπούλου"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="email" className="block text-sm font-medium text-ink">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={form.email}
            onChange={(e) => update("email", e.target.value)}
            className={inputClass}
            placeholder="you@example.com"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="orgName" className="block text-sm font-medium text-ink">
            Όνομα οργάνωσης (Προαιρετικό)
          </label>
          <input
            id="orgName"
            type="text"
            value={form.organizationName}
            onChange={(e) => update("organizationName", e.target.value)}
            className={inputClass}
            placeholder="π.χ. Μαρία & Γιώργος"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="password" className="block text-sm font-medium text-ink">
            Κωδικός
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => update("password", e.target.value)}
              className={`${inputClass} pr-12`}
              placeholder="••••••••"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-burgundy"
              aria-label={showPassword ? "Απόκρυψη κωδικού" : "Εμφάνιση κωδικού"}
            >
              <AuthEyeIcon open={showPassword} />
            </button>
          </div>
          <p className="text-xs leading-snug text-muted">
            Τουλάχιστον 8 χαρακτήρες, με κεφαλαίο, πεζό και αριθμό.
          </p>
        </div>

        <div className="space-y-2">
          <label htmlFor="confirmPassword" className="block text-sm font-medium text-ink">
            Επιβεβαίωση κωδικού
          </label>
          <div className="relative">
            <input
              id="confirmPassword"
              type={showConfirmPassword ? "text" : "password"}
              required
              minLength={8}
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={(e) => update("confirmPassword", e.target.value)}
              className={`${inputClass} pr-12`}
              placeholder="••••••••"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-burgundy"
              aria-label={showConfirmPassword ? "Απόκρυψη κωδικού" : "Εμφάνιση κωδικού"}
            >
              <AuthEyeIcon open={showConfirmPassword} />
            </button>
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-relaxed text-ink">
          <input
            type="checkbox"
            required
            checked={acceptTerms}
            onChange={(e) => setAcceptTerms(e.target.checked)}
            className="mt-0.5 size-[18px] shrink-0 rounded border-rule accent-burgundy"
          />
          <span>
            Αποδέχομαι τους{" "}
            <Link href="/terms" target="_blank" className="font-semibold text-burgundy underline">
              όρους χρήσης
            </Link>{" "}
            και έχω διαβάσει την{" "}
            <Link href="/privacy" target="_blank" className="font-semibold text-burgundy underline">
              πολιτική απορρήτου
            </Link>
            .
          </span>
        </label>

        <FormTurnstile key={turnstileKey} onToken={setTurnstileToken} />

        <div className="space-y-4 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xs bg-burgundy text-[15px] font-semibold text-white transition-colors hover:bg-burgundy-deep disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? "Εγγραφή..." : "Δημιουργία λογαριασμού"}
          </button>

          <p className="text-center text-[13px] text-muted">
            Έχετε ήδη λογαριασμό;{" "}
            <Link href="/login" className="font-semibold text-burgundy hover:underline">
              Σύνδεση
            </Link>
          </p>
        </div>
      </form>
    </div>
  );
}
