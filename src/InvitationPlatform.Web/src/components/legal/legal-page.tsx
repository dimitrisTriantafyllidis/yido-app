import Link from "next/link";
import type { ReactNode } from "react";
import { LandingLogo } from "@/components/landing/landing-logo";
import { LEGAL_IS_DRAFT, LEGAL_UPDATED, LEGAL_VERSION } from "@/lib/legal";

const LEGAL_LINKS = [
  { href: "/terms", label: "Όροι χρήσης" },
  { href: "/privacy", label: "Πολιτική απορρήτου" },
  { href: "/cookies", label: "Cookies" },
  { href: "/refunds", label: "Επιστροφές χρημάτων" },
];

/** Shared frame for /terms, /privacy, /cookies and /refunds. */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-rule bg-card px-4 py-4 sm:px-8">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <LandingLogo href="/" />
          <nav className="hidden gap-4 text-sm sm:flex">
            {LEGAL_LINKS.map((l) => (
              <Link key={l.href} href={l.href} className="text-muted hover:text-burgundy">
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-8">
        {LEGAL_IS_DRAFT ? (
          <p className="mb-6 rounded-xs border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Προσχέδιο: το κείμενο αυτό περιμένει τον έλεγχο νομικού και μπορεί να αλλάξει.
          </p>
        ) : null}
        <h1 className="font-atelier text-4xl leading-tight text-burgundy-deep">{title}</h1>
        <p className="mt-2 text-sm text-muted">
          Τελευταία ενημέρωση: {LEGAL_UPDATED} · Έκδοση {LEGAL_VERSION}
        </p>
        <article className="legal-prose mt-8 space-y-6 text-[15px] leading-relaxed text-ink">{children}</article>
        <nav className="mt-12 flex flex-wrap gap-4 border-t border-rule pt-6 text-sm sm:hidden">
          {LEGAL_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="text-burgundy underline">
              {l.label}
            </Link>
          ))}
        </nav>
      </main>
    </div>
  );
}

export function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 space-y-3">
      <h2 className="font-atelier text-[26px] leading-snug text-burgundy-deep">{title}</h2>
      {children}
    </section>
  );
}
