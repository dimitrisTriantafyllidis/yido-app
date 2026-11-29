"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CONSENT_CHANGED_EVENT,
  OPEN_CONSENT_EVENT,
  readConsent,
  saveConsent,
  type Consent,
} from "@/lib/consent";
import { captureFirstTouchUtm, clearFirstTouchUtm } from "@/lib/utm";

const PLAUSIBLE_DOMAIN = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN ?? "";
const PLAUSIBLE_SRC = process.env.NEXT_PUBLIC_PLAUSIBLE_SRC ?? "https://plausible.io/js/script.js";

/** Invitation pages belong to our customers' guests: no banner and never any analytics there. */
const isInvitationPage = (path: string) => path.startsWith("/e/");

function loadPlausible() {
  if (!PLAUSIBLE_DOMAIN || document.getElementById("plausible-script")) return;
  const script = document.createElement("script");
  script.id = "plausible-script";
  script.defer = true;
  script.src = PLAUSIBLE_SRC;
  script.dataset.domain = PLAUSIBLE_DOMAIN;
  document.head.appendChild(script);
}

/**
 * Consent banner (backlog §2.7): equal-weight Accept / Necessary only, and Plausible is loaded
 * only after "Accept". Withdrawing consent reloads the page so the script is gone.
 */
export function CookieConsent() {
  const pathname = usePathname();
  const [consent, setConsent] = useState<Consent | null | undefined>(undefined);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const current = readConsent();
    // Reading browser storage has to happen after mount (it does not exist on the server).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setConsent(current);
    if (current?.analytics) {
      loadPlausible();
      captureFirstTouchUtm();
    }

    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_CONSENT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, onOpen);
  }, []);

  useEffect(() => {
    const onChange = (e: Event) => {
      const next = (e as CustomEvent<Consent>).detail;
      if (next.analytics) {
        loadPlausible();
        captureFirstTouchUtm();
        return;
      }
      clearFirstTouchUtm();
      if (document.getElementById("plausible-script")) window.location.reload();
    };
    window.addEventListener(CONSENT_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(CONSENT_CHANGED_EVENT, onChange);
  }, []);

  if (consent === undefined || isInvitationPage(pathname)) return null;
  if (consent !== null && !open) return null;

  const choose = (analytics: boolean) => {
    setConsent(saveConsent(analytics));
    setOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Ρυθμίσεις cookies"
      className="fixed inset-x-0 bottom-0 z-[60] border-t border-[#EADFCB] bg-white px-4 py-4 shadow-[0_-8px_24px_rgba(31,15,18,0.08)] sm:inset-x-auto sm:bottom-4 sm:left-4 sm:max-w-md sm:rounded-2xl sm:border"
    >
      <p className="text-sm leading-relaxed text-[#3A2A2E]">
        Χρησιμοποιούμε μόνο τα απαραίτητα cookies για να λειτουργεί ο ιστότοπος. Με τη συγκατάθεσή σας μετράμε
        επισκέψεις με το Plausible, χωρίς cookies και χωρίς παρακολούθηση.{" "}
        <Link href="/cookies" className="font-medium text-[#4A1221] underline">
          Περισσότερα
        </Link>
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => choose(false)}
          className="h-11 rounded-lg border border-[#4A1221] text-sm font-semibold text-[#4A1221] hover:bg-[#FBF9F4]"
        >
          Μόνο απαραίτητα
        </button>
        <button
          type="button"
          onClick={() => choose(true)}
          className="h-11 rounded-lg border border-[#4A1221] bg-[#4A1221] text-sm font-semibold text-white hover:bg-[#3A0E1A]"
        >
          Αποδοχή
        </button>
      </div>
    </div>
  );
}
