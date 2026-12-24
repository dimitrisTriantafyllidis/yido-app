import type { Metadata } from "next";
import Link from "next/link";
import { LedgerSection, PageHeader, ProgressBar, StatusPill, buttonClass, type Tone } from "@/components/atelier/ui";
import { DemoBar } from "@/components/demo/demo-bar";

export const metadata: Metadata = {
  title: "Demo διοργανωτή | YIDO",
  description: "Δείτε πώς παρακολουθείτε απαντήσεις, καλεσμένους και τραπέζια στο YIDO.",
};

type Answer = "yes" | "no" | "waiting";

const ANSWERS: Record<Answer, { label: string; tone: Tone }> = {
  yes: { label: "Θα έρθει", tone: "ok" },
  no: { label: "Δεν μπορεί", tone: "danger" },
  waiting: { label: "Αναμονή", tone: "warn" },
};

const GUESTS: { name: string; people: number; answer: Answer; table: string | null; note?: string }[] = [
  { name: "Ελένη Παππά", people: 2, answer: "yes", table: "Τραπέζι 1", note: "Χορτοφαγικό μενού" },
  { name: "Νίκος Δημητρίου", people: 2, answer: "yes", table: "Τραπέζι 1" },
  { name: "Οικογένεια Γεωργίου", people: 4, answer: "yes", table: "Τραπέζι 2", note: "Ένα παιδικό κάθισμα" },
  { name: "Σοφία Αντωνίου", people: 1, answer: "no", table: null },
  { name: "Κώστας Ιωάννου", people: 2, answer: "waiting", table: null },
  { name: "Άννα Λαμπρή", people: 1, answer: "waiting", table: null },
];

const TABLES = [
  { name: "Τραπέζι 1", seats: 8 },
  { name: "Τραπέζι 2", seats: 8 },
];

const people = (filter: (guest: (typeof GUESTS)[number]) => boolean) =>
  GUESTS.filter(filter).reduce((sum, guest) => sum + guest.people, 0);

export default function DemoPortalPage() {
  const total = people(() => true);
  const yes = people((g) => g.answer === "yes");
  const no = people((g) => g.answer === "no");
  const waiting = total - yes - no;

  return (
    <div className="min-h-screen bg-paper text-ink">
      <DemoBar text="Demo διοργανωτή με φανταστικά στοιχεία." />
      <main className="mx-auto max-w-[1100px] px-5 py-10 md:py-14">
        <PageHeader
          className="mb-8"
          eyebrow="Γάμος"
          title="Μαρία & Γιώργος"
          description="Έτσι παρακολουθείτε την εκδήλωσή σας. Στον λογαριασμό σας αλλάζετε τα πάντα από εδώ."
        />

        <LedgerSection id="demo-answers" label="Απαντήσεις">
          <p className="text-lg">
            {yes} έρχονται, {no} δεν μπορεί και {waiting} δεν έχουν απαντήσει ακόμα.
          </p>
          <div
            role="img"
            aria-label={`Από ${total} άτομα: ${yes} έρχονται, ${no} δεν μπορεί, ${waiting} σε αναμονή`}
            className="mt-4 flex h-2.5 overflow-hidden bg-band"
          >
            <span className="bg-burgundy" style={{ width: `${(yes / total) * 100}%` }} />
            <span className="bg-leader" style={{ width: `${(no / total) * 100}%` }} />
          </div>
        </LedgerSection>

        <LedgerSection id="demo-guests" label="Καλεσμένοι">
          <ul className="border-b border-rule">
            {GUESTS.map((guest) => (
              <li
                key={guest.name}
                className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-rule py-3.5"
              >
                <div className="min-w-0">
                  <p className="font-semibold">{guest.name}</p>
                  <p className="text-sm text-muted">
                    {guest.people === 1 ? "1 άτομο" : `${guest.people} άτομα`}
                    {guest.table ? `, ${guest.table}` : ""}
                    {guest.note ? `. ${guest.note}` : ""}
                  </p>
                </div>
                <StatusPill tone={ANSWERS[guest.answer].tone}>{ANSWERS[guest.answer].label}</StatusPill>
              </li>
            ))}
          </ul>
        </LedgerSection>

        <LedgerSection id="demo-tables" label="Τραπέζια">
          <ul className="space-y-5">
            {TABLES.map((table) => {
              const seated = people((g) => g.table === table.name);
              return (
                <li key={table.name}>
                  <p className="mb-2 flex justify-between gap-4">
                    <span className="font-semibold">{table.name}</span>
                    <span className="text-muted">
                      {seated} από {table.seats} θέσεις
                    </span>
                  </p>
                  <ProgressBar value={seated} max={table.seats} label={`Θέσεις στο ${table.name}`} />
                </li>
              );
            })}
          </ul>
        </LedgerSection>

        <div className="flex flex-wrap items-center gap-4 border-t border-rule pt-8">
          <Link href="/register" className={buttonClass("primary")}>
            Δημιουργήστε εκδήλωση
          </Link>
          <Link href="/demo/gamos" className={buttonClass("outline")}>
            Δείτε την πρόσκληση
          </Link>
        </div>
      </main>
    </div>
  );
}
