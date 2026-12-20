"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { LandingLogo } from "@/components/landing/landing-logo";

const TEXT = {
  confirm: {
    title: "Επιβεβαίωση εγγραφής",
    body: "Πατήστε για να επιβεβαιώσετε ότι θέλετε να σας ενημερώσουμε όταν ανοίξει το YIDO.",
    button: "Επιβεβαίωση",
    done: "Ευχαριστούμε! Θα σας ενημερώσουμε μόλις ανοίξουμε.",
  },
  unsubscribe: {
    title: "Διαγραφή από τη λίστα",
    body: "Πατήστε για να σταματήσετε να λαμβάνετε email από εμάς.",
    button: "Διαγραφή",
    done: "Διαγραφήκατε. Δεν θα λάβετε άλλα email από τη λίστα.",
  },
} as const;

/**
 * Confirm / unsubscribe from the waitlist. It needs a click on purpose: mail scanners open links
 * automatically, and a plain GET would confirm or unsubscribe people without them knowing.
 */
export function WaitlistTokenAction({ action }: { action: "confirm" | "unsubscribe" }) {
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const t = TEXT[action];

  const run = async () => {
    setState("busy");
    try {
      await api(`/api/v1/waitlist/${action}`, { method: "POST", body: JSON.stringify({ token }) });
      setState("done");
    } catch {
      setState("error");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-4">
      <div className="w-full max-w-md border border-rule bg-card p-8 text-center">
        <div className="mb-6 flex justify-center">
          <LandingLogo href="/" size="lg" />
        </div>
        <h1 className="font-atelier text-4xl leading-tight text-burgundy-deep">{t.title}</h1>
        {state === "done" ? (
          <p className="mt-4 text-sm text-ok">{t.done}</p>
        ) : state === "error" || !token ? (
          <p className="mt-4 text-sm text-danger">Ο σύνδεσμος δεν είναι έγκυρος ή έχει λήξει.</p>
        ) : (
          <>
            <p className="mt-4 text-sm text-muted">{t.body}</p>
            <button
              type="button"
              onClick={run}
              disabled={state === "busy"}
              className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-xs bg-burgundy text-[15px] font-semibold text-white transition-colors hover:bg-burgundy-deep disabled:opacity-50"
            >
              {state === "busy" ? "..." : t.button}
            </button>
          </>
        )}
        <Link href="/" className="mt-6 inline-block text-sm text-burgundy underline">
          Αρχική σελίδα
        </Link>
      </div>
    </div>
  );
}
