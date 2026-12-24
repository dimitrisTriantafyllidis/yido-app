import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { buttonClass } from "@/components/atelier/ui";
import { getDemos } from "@/components/demo/demo-data";
import { LandingLogo } from "@/components/landing/landing-logo";

export const metadata: Metadata = {
  title: "Demo | YIDO",
  description: "Δείτε δείγματα προσκλήσεων για γάμο, βάπτιση και γενέθλια και δοκιμάστε το RSVP χωρίς εγγραφή.",
};

const textLink =
  "inline-flex min-h-11 items-center font-semibold text-burgundy underline decoration-1 underline-offset-4 hover:text-burgundy-deep";

export default function DemoIndexPage() {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="border-b border-rule">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between gap-4 px-5 py-5">
          <LandingLogo />
          <Link href="/register" className={buttonClass("primary")}>
            Δημιουργήστε εκδήλωση
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1100px] px-5 py-12 md:py-16">
        <h1 className="font-atelier text-4xl leading-tight text-burgundy-deep md:text-5xl">Δείτε το YIDO στην πράξη</h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">
          Ανοίξτε μια πρόσκληση όπως θα τη δουν οι καλεσμένοι σας και απαντήστε στο RSVP. Δεν χρειάζεται εγγραφή και
          τίποτα από όσα γράψετε δεν αποθηκεύεται.
        </p>

        <section aria-labelledby="demo-invitations" className="mt-12">
          <h2 id="demo-invitations" className="font-atelier text-2xl text-burgundy-deep">
            Για τους καλεσμένους
          </h2>
          <ul className="mt-4 border-b border-rule">
            {getDemos().map((demo) => (
              <li
                key={demo.slug}
                className="grid grid-cols-[88px_1fr] gap-x-5 border-t border-rule py-6 md:grid-cols-[120px_1fr_auto] md:items-center md:gap-x-8"
              >
                <Image
                  src={demo.view.coverImageUrl ?? ""}
                  alt=""
                  width={240}
                  height={300}
                  unoptimized
                  className="aspect-[4/5] w-full border border-rule object-cover"
                />
                <div className="min-w-0">
                  <p className="text-sm text-muted">{demo.label}</p>
                  <h3 className="font-atelier text-3xl leading-tight text-ink">{demo.title}</h3>
                  <p className="mt-2 max-w-lg text-[15px] leading-relaxed text-muted">{demo.summary}</p>
                </div>
                <Link href={`/demo/${demo.slug}`} className={`${textLink} col-start-2 md:col-start-3`}>
                  Άνοιγμα πρόσκλησης
                  <span className="sr-only">: {demo.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="demo-portal" className="mt-12">
          <h2 id="demo-portal" className="font-atelier text-2xl text-burgundy-deep">
            Για εσάς που διοργανώνετε
          </h2>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">
            Απαντήσεις, λίστα καλεσμένων και τραπέζια, συγκεντρωμένα σε μία σελίδα.
          </p>
          <Link href="/demo/portal" className={textLink}>
            Δείτε τη σελίδα του διοργανωτή
          </Link>
        </section>

        <p className="mt-12 border-t border-rule pt-5 text-sm leading-relaxed text-muted">
          Ορισμένα πρότυπα και ενότητες, όπως οι φωτογραφίες, είναι διαθέσιμα στα επί πληρωμή πακέτα.{" "}
          <Link href="/#packages" className="text-burgundy underline underline-offset-4">
            Σύγκριση πακέτων
          </Link>
        </p>
      </main>
    </div>
  );
}
