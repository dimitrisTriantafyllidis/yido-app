"use client";

import { FormEvent, Suspense, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { api, ApiError, getApiErrorMessage } from "@/lib/api";
import { inputClass } from "@/components/atelier/ui";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const email = searchParams.get("email") ?? "";
  const token = searchParams.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("Οι κωδικοί δεν ταιριάζουν.");
      return;
    }
    setSubmitting(true);
    try {
      await api("/api/v1/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ email, token, newPassword: password }),
      });
      setDone(true);
      setTimeout(() => router.push("/login"), 2000);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? getApiErrorMessage(err)
          : "Αποτυχία επαναφοράς."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-md border border-border bg-surface p-8">
      <h1 className="font-atelier text-4xl leading-tight text-burgundy-deep mb-2">Επαναφορά κωδικού</h1>
      <p className="text-sm text-muted mb-6">{email || "Συμπληρώστε νέο κωδικό"}</p>
      {done ? (
        <p className="text-success text-sm">Ο κωδικός άλλαξε. Μεταφορά στη σύνδεση...</p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          {error && (
            <div className="rounded-xs bg-destructive-light px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Νέος κωδικός"
            aria-label="Νέος κωδικός"
            className={inputClass}
          />
          <input
            type="password"
            required
            minLength={8}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Επιβεβαίωση"
            aria-label="Επιβεβαίωση κωδικού"
            className={inputClass}
          />
          <button
            type="submit"
            disabled={submitting || !token || !email}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xs bg-burgundy text-[15px] font-semibold text-white transition-colors hover:bg-burgundy-deep disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? "Αποθήκευση..." : "Αποθήκευση"}
          </button>
        </form>
      )}
      <p className="mt-4 text-center text-sm">
        <Link href="/login" className="font-semibold text-burgundy underline underline-offset-4">
          Σύνδεση
        </Link>
      </p>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-bg px-4">
      <Suspense fallback={<div className="text-sm">Φόρτωση...</div>}>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
