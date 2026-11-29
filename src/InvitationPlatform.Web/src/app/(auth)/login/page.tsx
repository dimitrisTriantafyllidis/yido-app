"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LandingLogo } from "@/components/landing/landing-logo";
import { AuthEyeIcon } from "@/components/auth/auth-eye-icon";
import { useAuth } from "@/lib/auth-context";
import { api, ApiError, getApiErrorCode, getApiErrorMessage } from "@/lib/api";
import { FormTurnstile } from "@/components/auth/form-turnstile";

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [mfaStep, setMfaStep] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const [unverified, setUnverified] = useState(false);
  const [resent, setResent] = useState(false);
  // The API asks for Turnstile after a few wrong passwords on the same account.
  const [captchaNeeded, setCaptchaNeeded] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  // Tokens are single-use: a new key remounts the widget for a fresh one after a failed submit.
  const [turnstileKey, setTurnstileKey] = useState(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setUnverified(false);
    setSubmitting(true);

    try {
      const result = await login(
        email,
        password,
        rememberMe,
        mfaStep ? mfaCode : undefined,
        turnstileToken ?? undefined
      );
      if (result === "mfa") {
        setMfaStep(true);
        return;
      }
      router.push("/dashboard");
    } catch (err) {
      setTurnstileToken(null);
      setTurnstileKey((k) => k + 1);
      if (err instanceof ApiError && getApiErrorCode(err) === "email_not_confirmed") {
        setUnverified(true);
      } else if (err instanceof ApiError && getApiErrorCode(err) === "captcha_required") {
        setCaptchaNeeded(true);
        setError(turnstileToken ? getApiErrorMessage(err) : "Ολοκληρώστε τον έλεγχο ασφαλείας και πατήστε ξανά Σύνδεση.");
      } else if (err instanceof ApiError) {
        setError(
          mfaStep && err.status === 401
            ? "Λάθος κωδικός επαλήθευσης. Δοκιμάστε ξανά."
            : getApiErrorMessage(err, "Σφάλμα σύνδεσης. Δοκιμάστε ξανά.")
        );
      } else {
        setError("Σφάλμα σύνδεσης. Δοκιμάστε ξανά.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resendVerification = async () => {
    try {
      await api("/api/v1/auth/resend-verification", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
    } finally {
      setResent(true);
    }
  };

  const inputClass =
    "h-12 w-full rounded-lg border border-[#EADFCB] bg-[#FBF9F4] px-4 text-sm text-[#1F0F12] placeholder:text-[#6E5B60] outline-none focus:border-[#4A1221] focus:ring-1 focus:ring-[#4A1221]";

  return (
    <div className="w-full max-w-[460px] rounded-2xl border border-[#EADFCB] bg-white p-6 shadow-[0_8px_16px_rgba(31,15,18,0.05)] sm:p-10">
      <div className="mb-8 flex flex-col items-center gap-4 text-center">
        <LandingLogo href="/" size="lg" />
        <div className="space-y-1.5">
          <h1 className="font-display text-4xl text-[#4A1221]">Καλωσήρθατε</h1>
          <p className="text-sm text-[#6E5B60]">Συνδεθείτε στον λογαριασμό σας</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {error ? (
          <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        ) : null}

        {unverified ? (
          <div className="space-y-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <p>Επιβεβαιώστε πρώτα το email σας. Σας στείλαμε έναν σύνδεσμο κατά την εγγραφή.</p>
            {resent ? (
              <p className="font-medium">Αν ο λογαριασμός υπάρχει, στάλθηκε νέος σύνδεσμος.</p>
            ) : (
              <button type="button" onClick={resendVerification} className="font-semibold underline">
                Αποστολή νέου συνδέσμου
              </button>
            )}
          </div>
        ) : null}

        {mfaStep ? (
          <div className="space-y-2">
            <label htmlFor="mfaCode" className="block text-sm font-medium text-[#1F0F12]">
              Κωδικός από την εφαρμογή επαλήθευσης
            </label>
            <input
              id="mfaCode"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              autoFocus
              maxLength={7}
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              className={`${inputClass} tracking-[0.3em]`}
              placeholder="123456"
            />
          </div>
        ) : null}

        <div className="space-y-2">
          <label htmlFor="email" className="block text-sm font-medium text-[#1F0F12]">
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

        <div className="space-y-2">
          <label htmlFor="password" className="block text-sm font-medium text-[#1F0F12]">
            Κωδικός
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${inputClass} pr-12`}
              placeholder="••••••••"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E5B60] hover:text-[#4A1221]"
              aria-label={showPassword ? "Απόκρυψη κωδικού" : "Εμφάνιση κωδικού"}
            >
              <AuthEyeIcon open={showPassword} />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-[13px]">
          <label className="flex cursor-pointer items-center gap-2 text-[#1F0F12]">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="size-[18px] rounded border-[#EADFCB] accent-[#4A1221]"
            />
            Να με θυμάσαι
          </label>
          <Link href="/forgot-password" className="font-medium text-[#4A1221] hover:underline">
            Ξεχάσατε τον κωδικό;
          </Link>
        </div>

        {captchaNeeded ? <FormTurnstile key={turnstileKey} onToken={setTurnstileToken} /> : null}

        <button
          type="submit"
          disabled={submitting}
          className="h-12 w-full rounded-lg bg-[#4A1221] text-sm font-semibold text-white transition-colors hover:bg-[#3A0E1A] disabled:opacity-50"
        >
          {submitting ? "Σύνδεση..." : mfaStep ? "Επαλήθευση" : "Σύνδεση"}
        </button>

        <p className="text-center text-[13px] text-[#6E5B60]">
          Δεν έχετε λογαριασμό;{" "}
          <Link href="/register" className="font-semibold text-[#4A1221] hover:underline">
            Εγγραφή
          </Link>
        </p>
      </form>
    </div>
  );
}
