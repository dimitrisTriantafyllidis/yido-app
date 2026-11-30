import type { Metadata } from "next";
import Link from "next/link";
import { LandingLogo } from "@/components/landing/landing-logo";
import { ReportProblemForm } from "@/components/support/report-problem-form";

export const metadata: Metadata = { title: "Βοήθεια | YIDO" };

const FAQ: { q: string; a: string }[] = [
  {
    q: "Πώς ξεκινάω;",
    a: "Δημιουργήστε δωρεάν λογαριασμό, επιβεβαιώστε το email σας και πατήστε «Νέα εκδήλωση». Κάθε νέα εκδήλωση ξεκινά στο δωρεάν πακέτο Free.",
  },
  {
    q: "Τι περιλαμβάνει το δωρεάν πακέτο;",
    a: "Ψηφιακή πρόσκληση, χάρτη, QR και βασικό RSVP για έως 30 άτομα. Μένει online 30 ημέρες από την πρώτη δημοσίευση.",
  },
  {
    q: "Πώς μετράνε τα άτομα;",
    a: "Κάθε καλεσμένος μετρά ως ένα άτομο, μαζί με τους συνοδούς που του επιτρέπετε να φέρει. Π.χ. ένας καλεσμένος με δύο συνοδούς μετρά τρία άτομα.",
  },
  {
    q: "Μέχρι πότε μένει online η πρόσκληση;",
    a: "Τα πληρωμένα πακέτα μένουν online έως 3 μήνες μετά την ημερομηνία της εκδήλωσης. Μετά, για άλλους 3 μήνες, μπορείτε να δείτε και να κατεβάσετε τα δεδομένα σας.",
  },
  {
    q: "Μπορώ να αλλάξω την ημερομηνία της εκδήλωσης;",
    a: "Ναι, έως 2 φορές από το ίδιο το YIDO. Για περισσότερες αλλαγές γράψτε μας και θα το κάνουμε για εσάς.",
  },
  {
    q: "Πώς φέρνω τη λίστα καλεσμένων από το Excel;",
    a: "Στη σελίδα «Καλεσμένοι» πατήστε «Εισαγωγή Excel/CSV». Η πρώτη γραμμή πρέπει να έχει τίτλους στηλών (Όνομα, Επώνυμο, Email, Τηλέφωνο, Ομάδα, Συνοδοί). Θα δείτε προεπισκόπηση πριν την εισαγωγή.",
  },
  {
    q: "Πώς απαντούν οι καλεσμένοι;",
    a: "Στέλνετε τον σύνδεσμο ή το QR της πρόσκλησης. Οι καλεσμένοι απαντούν χωρίς λογαριασμό και μπορούν να αλλάξουν την απάντησή τους αργότερα.",
  },
  {
    q: "Μπορώ να αναβαθμίσω πακέτο;",
    a: "Ναι, από τη σελίδα «Πακέτα» της εκδήλωσης. Για επιστροφές χρημάτων δείτε την πολιτική επιστροφών.",
  },
];

/** Customer help (backlog §3): FAQ plus "Report a problem". */
export default function HelpPage() {
  return (
    <div className="min-h-screen bg-[#FBF9F4]">
      <header className="border-b border-[#EADFCB] bg-white px-4 py-4 sm:px-8">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <LandingLogo href="/" />
          <Link href="/dashboard" className="text-sm font-medium text-[#4A1221] hover:underline">
            Οι εκδηλώσεις μου
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-8">
        <h1 className="font-display text-4xl text-[#1F0F12]">Βοήθεια</h1>
        <p className="mt-2 text-[#6E5B60]">Απαντήσεις στις πιο συχνές ερωτήσεις.</p>

        <div className="mt-8 divide-y divide-[#EADFCB] rounded-2xl border border-[#EADFCB] bg-white">
          {FAQ.map((item) => (
            <details key={item.q} className="group px-5 py-4">
              <summary className="cursor-pointer list-none font-medium text-[#1F0F12] marker:hidden">
                <span className="mr-2 inline-block text-[#C39C5E] transition group-open:rotate-90">›</span>
                {item.q}
              </summary>
              <p className="mt-2 pl-5 text-sm leading-relaxed text-[#3A2A2E]">{item.a}</p>
            </details>
          ))}
        </div>

        <section id="report" className="mt-12 scroll-mt-20 rounded-2xl border border-[#EADFCB] bg-white p-5 sm:p-6">
          <h2 className="font-display text-2xl text-[#1F0F12]">Αναφορά προβλήματος</h2>
          <p className="mb-4 mt-1 text-sm text-[#6E5B60]">Κάτι δεν δουλεύει όπως περιμένατε; Πείτε μας.</p>
          <ReportProblemForm />
        </section>

        <p className="mt-8 text-sm text-[#6E5B60]">
          Δείτε επίσης τους <Link href="/terms" className="underline">όρους χρήσης</Link>, την{" "}
          <Link href="/privacy" className="underline">πολιτική απορρήτου</Link> και την{" "}
          <Link href="/refunds" className="underline">πολιτική επιστροφών</Link>.
        </p>
      </main>
    </div>
  );
}
