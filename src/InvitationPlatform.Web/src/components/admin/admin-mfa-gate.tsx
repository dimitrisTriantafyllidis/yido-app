"use client";

import { useState } from "react";
import { api, ApiError, getApiErrorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { AuthUser } from "@/lib/types";

interface MfaSetup {
  sharedKey: string;
  authenticatorUri: string;
  qrCodeDataUrl: string;
}

/**
 * Shown instead of the admin pages while the session has not passed 2FA.
 * First-time admins enrol an authenticator app here; admins who already use 2FA
 * are asked to sign in again with their code.
 */
export function AdminMfaGate({ user, onLogout }: { user: AuthUser; onLogout: () => Promise<void> }) {
  const { refresh } = useAuth();
  const [setup, setSetup] = useState<MfaSetup | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setError("");
    setBusy(true);
    try {
      setSetup(await api<MfaSetup>("/api/v1/auth/mfa/enable", { method: "POST" }));
    } catch (err) {
      setError(err instanceof ApiError ? getApiErrorMessage(err) : "Κάτι πήγε στραβά.");
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api("/api/v1/auth/mfa/verify", { method: "POST", body: JSON.stringify({ code }) });
      await refresh();
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 400
          ? "Λάθος κωδικός. Ελέγξτε την ώρα της συσκευής σας και δοκιμάστε ξανά."
          : "Κάτι πήγε στραβά."
      );
    } finally {
      setBusy(false);
    }
  };

  // Formats the key in groups of 4 so it is easier to type by hand.
  const groupedKey = setup?.sharedKey.match(/.{1,4}/g)?.join(" ") ?? "";

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F9F8F6] px-4 py-10">
      <div className="w-full max-w-[460px] rounded-2xl border border-[#EDE8E3] bg-white p-6 sm:p-10">
        <h1 className="font-display text-3xl text-[#1C1516]">Επαλήθευση δύο βημάτων</h1>

        {user.mfaEnabled ? (
          <>
            <p className="mt-3 text-sm leading-relaxed text-[#6E6263]">
              Η πρόσβαση διαχειριστή χρειάζεται σύνδεση με κωδικό από την εφαρμογή επαλήθευσης.
              Αποσυνδεθείτε και συνδεθείτε ξανά με τον κωδικό σας.
            </p>
            <button
              type="button"
              onClick={onLogout}
              className="mt-6 h-12 w-full rounded-lg bg-[#1C1516] text-sm font-semibold text-white"
            >
              Αποσύνδεση
            </button>
          </>
        ) : !setup ? (
          <>
            <p className="mt-3 text-sm leading-relaxed text-[#6E6263]">
              Για να χρησιμοποιήσετε τη διαχείριση, ενεργοποιήστε την επαλήθευση δύο βημάτων με μια
              εφαρμογή όπως Google Authenticator, Microsoft Authenticator ή 1Password.
            </p>
            {error ? <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}
            <button
              type="button"
              onClick={start}
              disabled={busy}
              className="mt-6 h-12 w-full rounded-lg bg-[#1C1516] text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy ? "..." : "Ενεργοποίηση"}
            </button>
          </>
        ) : (
          <form onSubmit={verify} className="mt-4 space-y-4">
            <p className="text-sm leading-relaxed text-[#6E6263]">
              1. Σαρώστε τον κωδικό QR με την εφαρμογή σας ή πληκτρολογήστε το κλειδί.
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element -- inline data URL, no optimisation needed */}
            <img
              src={setup.qrCodeDataUrl}
              alt="Κωδικός QR για την εφαρμογή επαλήθευσης"
              width={200}
              height={200}
              className="mx-auto rounded border border-[#EDE8E3]"
            />
            <p className="break-all rounded bg-[#F9F8F6] px-3 py-2 text-center font-mono text-sm text-[#1C1516]">
              {groupedKey}
            </p>
            <label htmlFor="adminMfaCode" className="block text-sm text-[#6E6263]">
              2. Γράψτε τον 6ψήφιο κωδικό που δείχνει η εφαρμογή.
            </label>
            <input
              id="adminMfaCode"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={7}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="h-12 w-full rounded-lg border border-[#EDE8E3] px-4 text-center text-lg tracking-[0.3em] outline-none focus:border-[#1C1516]"
              placeholder="123456"
            />
            {error ? <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}
            <button
              type="submit"
              disabled={busy}
              className="h-12 w-full rounded-lg bg-[#1C1516] text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy ? "..." : "Επιβεβαίωση"}
            </button>
          </form>
        )}

        {!user.mfaEnabled ? (
          <button type="button" onClick={onLogout} className="mt-4 w-full text-center text-sm text-[#6E6263] hover:underline">
            Αποσύνδεση
          </button>
        ) : null}
      </div>
    </div>
  );
}
