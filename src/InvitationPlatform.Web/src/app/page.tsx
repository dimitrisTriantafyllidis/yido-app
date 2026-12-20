import Image from "next/image";
import Link from "next/link";
import { CheckIcon, FeatureIcon, SocialIcon } from "@/components/landing/landing-icons";
import { LandingLogo } from "@/components/landing/landing-logo";
import { LandingNav } from "@/components/landing/landing-nav";
import { WaitlistForm } from "@/components/landing/waitlist-form";
import { CookieSettingsButton } from "@/components/consent/cookie-settings-button";

const FEATURES = [
  {
    icon: "/landing/mail.svg",
    title: "Ψηφιακό Προσκλητήριο",
    body: "Μοναδική σελίδα εκδήλωσης, προσαρμοσμένη απόλυτα στο στυλ και το θέμα της επιλογής σας.",
  },
  {
    icon: "/landing/map-pin.svg",
    title: "Χάρτες & Τοποθεσίες",
    body: "Καθοδηγήστε τους καλεσμένους σας με ακρίβεια στην εκκλησία, το δημαρχείο ή το κέντρο δεξιώσεων.",
  },
  {
    icon: "/landing/check-circle.svg",
    title: "RSVP (Επιβεβαίωση)",
    body: "Online φόρμα για εύκολη δήλωση συμμετοχής, αριθμού ατόμων και διατροφικών προτιμήσεων.",
  },
  {
    icon: "/landing/image.svg",
    title: "Gallery Φωτογραφιών",
    body: "Μοιραστείτε τις αγαπημένες σας στιγμές πριν την εκδήλωση ή επιτρέψτε στους καλεσμένους να ανεβάσουν τις δικές τους.",
  },
  {
    icon: "/landing/grid.svg",
    title: "Seating Plan (Χάρτης Θέσεων)",
    body: "Οργανώστε έξυπνα τα τραπέζια και τις θέσεις των καλεσμένων σας με το εύχρηστο drag-and-drop εργαλείο.",
    badge: "NEW",
  },
  {
    icon: "/landing/smartphone.svg",
    title: "Mobile Friendly",
    body: "Εγγυημένη άψογη εμφάνιση και λειτουργία σε όλα τα κινητά τηλέφωνα, tablet και υπολογιστές.",
  },
] as const;

const STEPS = [
  {
    n: "1",
    title: "Δημιουργήστε την εκδήλωσή σας",
    body: "Επιλέξτε ένα από τα πολυτελή εικαστικά πρότυπα και συμπληρώστε τις λεπτομέρειες της ημέρας σας.",
  },
  {
    n: "2",
    title: "Μοιραστείτε το link ή το QR Code",
    body: "Στείλτε την πρόσκληση εύκολα μέσω Viber, WhatsApp, SMS ή social media στους καλεσμένους σας.",
  },
  {
    n: "3",
    title: "Οι καλεσμένοι επιβεβαιώνουν",
    body: "Δείτε τις απαντήσεις τους άμεσα στο δικό σας control panel, μαζί με επιλογές για το μενού ή τη διαμονή.",
  },
] as const;

const FAQS = [
  {
    q: "Χρειάζονται οι καλεσμένοι εφαρμογή;",
    a: "Όχι. Ανοίγουν το link στο κινητό τους και βλέπουν την πρόσκληση, τους χάρτες και τη φόρμα RSVP.",
  },
  {
    q: "Πότε πληρώνω;",
    a: "Ξεκινάτε δωρεάν. Επιλέγετε πακέτο όταν είστε έτοιμοι να δημοσιεύσετε την εκδήλωσή σας.",
  },
  {
    q: "Μπορώ να δω ένα παράδειγμα;",
    a: "Ναι — το Demo είναι μια πλήρης δημοσιευμένη πρόσκληση, όπως θα τη δουν οι καλεσμένοι σας.",
  },
] as const;

const btnPrimary =
  "inline-flex items-center justify-center rounded-sm bg-[var(--landing-burgundy)] px-6 py-3.5 text-[15px] font-semibold text-white transition-colors hover:bg-[var(--landing-burgundy-deep)]";
const btnOutline =
  "inline-flex items-center justify-center rounded-sm border border-[var(--landing-burgundy)] px-6 py-3.5 text-[15px] font-semibold text-[var(--landing-burgundy)] transition-colors hover:bg-[var(--landing-burgundy)] hover:text-white";

export default function Home() {
  return (
    <div className="landing min-h-full bg-[var(--landing-paper)] text-[var(--landing-ink)]">
      <LandingNav />

      <main>
        <section className="px-5 pb-16 pt-12 md:px-10 md:pb-24 md:pt-16 lg:px-20">
          <div className="mx-auto flex max-w-[1200px] flex-col items-center gap-14 lg:flex-row lg:gap-20">
            <div className="flex min-w-0 flex-1 flex-col items-start gap-7">
              <p className="text-xs font-semibold tracking-[0.08em] text-[var(--landing-muted)]">
                YIDO – YOUR IMPORTANT DAY ONLINE
              </p>
              <h1 className="font-atelier text-[44px] leading-[1.05] tracking-[-0.01em] text-[var(--landing-burgundy-deep)] sm:text-[56px] lg:text-[68px]">
                Όλα όσα χρειάζονται οι
                <br />
                καλεσμένοι σας, σε ένα link.
              </h1>
              <p className="max-w-xl text-lg leading-relaxed text-[var(--landing-muted)]">
                Δημιουργήστε κομψές ψηφιακές προσκλήσεις για γάμους, βαπτίσεις και πάρτι γενεθλίων.
                Διαχειριστείτε τους καλεσμένους σας και τις επιβεβαιώσεις παρουσίας (RSVP), όλα από ένα μέρος.
              </p>
              <div className="flex flex-wrap gap-4">
                <Link href="/register" className={btnPrimary}>
                  Δημιουργήστε Εκδήλωση
                </Link>
                <Link href="/e/maria-giorgos-gamos" className={btnOutline}>
                  Δείτε Demo
                </Link>
              </div>
            </div>

            <div className="flex w-full flex-1 items-center justify-center">
              <Link
                href="/e/maria-giorgos-gamos"
                aria-label="Άνοιγμα demo πρόσκλησης"
                className="relative block h-[470px] w-full max-w-[400px] sm:h-[520px] sm:max-w-[440px]"
              >
                <span
                  aria-hidden
                  className="absolute bottom-3 left-0 right-0 h-[52%] bg-[var(--landing-burgundy)] shadow-[0_18px_30px_rgba(42,12,20,0.25)]"
                />
                <span
                  className="absolute bottom-[22%] left-[12%] right-[12%] top-0 -rotate-2 border border-[var(--landing-rule)] bg-[var(--landing-card)] p-3 shadow-[0_8px_18px_rgba(42,12,20,0.15)]"
                >
                  <span className="flex h-full flex-col overflow-hidden border border-[var(--landing-gold)]">
                    <span className="relative block h-[34%] w-full shrink-0">
                      <Image
                        src="/landing/hero.png"
                        alt=""
                        fill
                        priority
                        sizes="(min-width: 640px) 330px, 300px"
                        className="object-cover"
                      />
                    </span>
                    <span className="flex flex-1 flex-col items-center justify-center gap-1.5 px-3 text-center">
                      <span className="font-atelier text-[30px] leading-none text-[var(--landing-burgundy-deep)]">
                        Γιώργος &amp; Μαρία
                      </span>
                      <span className="font-atelier text-[15px] italic text-[var(--landing-muted)]">
                        Σας προσκαλούν στον γάμο τους
                      </span>
                      <span className="mt-1 block h-px w-10 bg-[var(--landing-gold)]" />
                      <span className="text-xs text-[var(--landing-ink)]">Σάββατο, 18 Σεπτεμβρίου 2027</span>
                      <span className="mt-1 rounded-sm bg-[var(--landing-burgundy)] px-4 py-2 text-[11px] font-semibold text-white">
                        Επιβεβαίωση Παρουσίας
                      </span>
                    </span>
                  </span>
                </span>
                <span
                  aria-hidden
                  className="absolute bottom-3 left-0 right-0 h-[52%] bg-[#5a1a2c] [clip-path:polygon(0_38%,50%_74%,100%_38%,100%_100%,0_100%)]"
                />
                <span
                  aria-hidden
                  className="font-atelier absolute bottom-[19%] left-1/2 flex size-14 -translate-x-1/2 items-center justify-center rounded-full bg-[var(--landing-seal)] text-lg text-[var(--landing-gold-text)] shadow-[inset_0_0_0_4px_var(--landing-burgundy),0_3px_8px_rgba(0,0,0,0.35)]"
                >
                  Γ&amp;Μ
                </span>
              </Link>
            </div>
          </div>
        </section>

        <LedgerSection id="how" kicker="Πώς λειτουργεί" title="Τρία απλά βήματα προς την τέλεια διοργάνωση" tone="warm">
          <ol className="grid gap-10 md:grid-cols-3 md:gap-12">
            {STEPS.map((step) => (
              <li key={step.n} className="flex flex-col gap-3 border-t border-[var(--landing-gold)] pt-5">
                <span className="font-atelier text-5xl leading-none text-[var(--landing-burgundy)]">{step.n}</span>
                <h3 className="font-atelier text-2xl leading-snug text-[var(--landing-ink)]">{step.title}</h3>
                <p className="text-[15px] leading-relaxed text-[var(--landing-muted)]">{step.body}</p>
              </li>
            ))}
          </ol>
        </LedgerSection>

        <LedgerSection id="features" kicker="Τι περιλαμβάνεται" title="Όλα όσα χρειάζεστε σε μία πλατφόρμα">
          <div className="grid gap-x-14 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <article key={feature.title} className="flex gap-4 border-t border-[var(--landing-rule)] py-6">
                <FeatureIcon src={feature.icon} />
                <div className="min-w-0">
                  <h3 className="font-atelier text-[22px] leading-snug text-[var(--landing-ink)]">
                    {feature.title}
                    {"badge" in feature ? (
                      <span className="ml-2 rounded-full bg-[#f6edd8] px-2 py-0.5 align-middle font-sans text-xs font-semibold text-[#6b4e10]">
                        Νέο
                      </span>
                    ) : null}
                  </h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-[var(--landing-muted)]">{feature.body}</p>
                </div>
              </article>
            ))}
          </div>
        </LedgerSection>

        <LedgerSection id="packages" kicker="Πακέτα" title="Επιλέξτε το ιδανικό πλάνο για εσάς" tone="warm">
          <div className="grid items-start gap-x-8 gap-y-12 sm:grid-cols-2 xl:grid-cols-4">
            <PricingCard
              name="Free"
              blurb="Για να ξεκινήσετε"
              price="€0"
              items={["Ψηφιακό προσκλητήριο", "Χάρτης & QR Code", "Βασικό RSVP", "Έως 30 άτομα", "Online για 30 ημέρες"]}
              cta="Ξεκινήστε δωρεάν"
            />
            <PricingCard
              name="Silver"
              blurb="Για μικρές εκδηλώσεις"
              price="€49"
              items={["Όλα του Free", "Έως 100 άτομα", "Λίστα δώρων / IBAN", "Online έως 3 μήνες μετά την εκδήλωση"]}
              cta="Επιλογή Silver"
            />
            <PricingCard
              name="Gold"
              blurb="Για γάμους & βαπτίσεις"
              price="€119"
              items={["Όλα του Silver", "Έως 300 άτομα", "Πλήρες RSVP & γκαλερί", "Δικό σας URL, χρώματα & τραπέζια"]}
              cta="Επιλογή Gold"
              featured
            />
            <PricingCard
              name="Platinum"
              blurb="Η απόλυτη εμπειρία"
              price="€199"
              items={["Όλα του Gold", "Έως 1.000 άτομα", "Βίντεο & μουσική", "Premium templates"]}
              cta="Επιλογή Platinum"
            />
          </div>
        </LedgerSection>

        <LedgerSection id="waitlist" kicker="Σύντομα" title="Μάθετε πρώτοι πότε ανοίγουμε">
          <div className="max-w-xl">
            <p className="text-[15px] leading-relaxed text-[var(--landing-muted)]">
              Αφήστε το email σας και θα σας ειδοποιήσουμε μόλις το YIDO είναι διαθέσιμο.
            </p>
            <div className="mt-8">
              <WaitlistForm />
            </div>
          </div>
        </LedgerSection>

        <LedgerSection id="faq" kicker="FAQ" title="Συχνές ερωτήσεις" tone="warm">
          <div className="max-w-3xl divide-y divide-[var(--landing-rule)] border-y border-[var(--landing-rule)]">
            {FAQS.map((item) => (
              <div key={item.q} className="py-6">
                <h3 className="font-atelier text-2xl text-[var(--landing-ink)]">{item.q}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-[var(--landing-muted)]">{item.a}</p>
              </div>
            ))}
          </div>
        </LedgerSection>

        <section className="bg-[var(--landing-burgundy-deep)] px-5 py-20 text-center md:px-10 md:py-24 lg:px-20">
          <div className="mx-auto flex max-w-[720px] flex-col items-center gap-10">
            <div className="flex flex-col gap-4">
              <h2 className="font-atelier text-4xl leading-tight text-white md:text-[52px]">
                Δημιουργήστε τη δική σας σελίδα εκδήλωσης σήμερα.
              </h2>
              <p className="text-base text-[#ebdcd6]">
                Ξεκινήστε εύκολα και γρήγορα. Δώστε στους καλεσμένους σας μια ψηφιακή εμπειρία που θα θυμούνται.
              </p>
            </div>
            <Link
              href="/register"
              className="inline-flex items-center justify-center rounded-sm bg-[var(--landing-paper)] px-6 py-3.5 text-[15px] font-semibold text-[var(--landing-burgundy-deep)] transition-colors hover:bg-white"
            >
              Ξεκινήστε Δωρεάν
            </Link>
          </div>
        </section>
      </main>

      <footer id="contact" className="scroll-mt-24 border-t border-[var(--landing-rule)] bg-[var(--landing-card)] px-5 pb-10 pt-16 md:px-10 lg:px-20 lg:pt-20">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-16">
          <div className="flex flex-col gap-12 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-[300px]">
              <LandingLogo />
              <p className="mt-4 text-sm leading-relaxed text-[var(--landing-muted)]">
                Ψηφιακές προσκλήσεις υψηλής αισθητικής για τις πιο σημαντικές στιγμές της ζωής σας.
              </p>
            </div>

            <div className="flex flex-wrap gap-12 lg:gap-16">
              <FooterCol
                title="Εταιρεία"
                links={[
                  { href: "#how", label: "Σχετικά" },
                  { href: "/e/maria-giorgos-gamos", label: "Πρότυπα" },
                  { href: "#packages", label: "Τιμολόγηση" },
                ]}
              />
              <FooterCol
                title="Υποστήριξη"
                links={[
                  { href: "#faq", label: "Συχνές Ερωτήσεις" },
                  { href: "mailto:hello@yido.gr", label: "Επικοινωνία" },
                ]}
              />
              <FooterCol
                title="Νομικά"
                links={[
                  { href: "/terms", label: "Όροι Χρήσης" },
                  { href: "/privacy", label: "Προσωπικά Δεδομένα" },
                  { href: "/cookies", label: "Cookies" },
                  { href: "/refunds", label: "Επιστροφές" },
                ]}
              />
              <div className="flex flex-col gap-4">
                <p className="text-sm font-semibold text-[var(--landing-ink)]">Ακολουθήστε μας</p>
                <div className="flex gap-3">
                  <SocialIcon src="/landing/instagram.svg" label="Instagram" href="https://instagram.com" />
                  <SocialIcon src="/landing/facebook.svg" label="Facebook" href="https://facebook.com" />
                  <SocialIcon src="/landing/x.svg" label="X" href="https://x.com" />
                </div>
                <a href="mailto:hello@yido.gr" className="text-sm text-[var(--landing-muted)] hover:text-[var(--landing-burgundy)]">
                  hello@yido.gr
                </a>
              </div>
            </div>
          </div>

          <div className="border-t border-[var(--landing-rule)] pt-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-[var(--landing-muted)]">© 2026 YIDO. Όλα τα δικαιώματα διατηρούνται.</p>
              <CookieSettingsButton className="text-[13px] text-[var(--landing-muted)] underline hover:text-[var(--landing-burgundy)]" />
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

function LedgerSection({
  id,
  kicker,
  title,
  tone = "paper",
  children,
}: {
  id: string;
  kicker: string;
  title: string;
  tone?: "paper" | "warm";
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={`scroll-mt-24 border-t border-[var(--landing-rule)] px-5 py-20 md:px-10 md:py-24 lg:px-20 ${
        tone === "warm" ? "bg-[#efe8dc]" : ""
      }`}
    >
      <div className="mx-auto grid max-w-[1200px] gap-6 lg:grid-cols-[200px_1fr] lg:gap-12">
        <p className="font-atelier text-xl italic text-[var(--landing-burgundy)] lg:pt-3">{kicker}</p>
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="font-atelier text-3xl leading-tight text-[var(--landing-burgundy-deep)] md:text-[44px]">
            {title}
          </h2>
          <div className="mt-12">{children}</div>
        </div>
      </div>
    </section>
  );
}

function PricingCard({
  name,
  blurb,
  price,
  items,
  cta,
  featured = false,
}: {
  name: string;
  blurb: string;
  price: string;
  items: string[];
  cta: string;
  featured?: boolean;
}) {
  return (
    <article
      className={`flex flex-col gap-6 border-t-[3px] pt-5 ${
        featured ? "border-[var(--landing-burgundy)]" : "border-[var(--landing-rule)]"
      }`}
    >
      <div className="flex flex-col gap-1.5">
        <h3 className="font-atelier text-[30px] leading-none text-[var(--landing-ink)]">
          <span className={featured ? "text-[var(--landing-burgundy)]" : ""}>{name}</span>
          {featured ? (
            <span className="ml-2 rounded-full bg-[var(--landing-burgundy)] px-2.5 py-0.5 align-middle font-sans text-xs font-semibold text-white">
              Πιο δημοφιλές
            </span>
          ) : null}
        </h3>
        <p className="text-sm text-[var(--landing-muted)]">{blurb}</p>
      </div>
      <p className="flex items-baseline gap-1.5">
        <span className={`font-atelier text-5xl ${featured ? "text-[var(--landing-burgundy)]" : "text-[var(--landing-ink)]"}`}>
          {price}
        </span>
        <span className="text-sm text-[var(--landing-muted)]">/ εκδήλωση</span>
      </p>
      <ul className="flex flex-col gap-3.5 border-t border-[var(--landing-rule)] pt-5">
        {items.map((item) => (
          <li key={item} className="flex items-start gap-2 text-sm text-[var(--landing-ink)]">
            <span className="mt-0.5">
              <CheckIcon variant={featured ? "burgundy" : "gold"} />
            </span>
            <span className={featured ? "font-semibold" : ""}>{item}</span>
          </li>
        ))}
      </ul>
      <Link href="/register" className={featured ? btnPrimary : btnOutline}>
        {cta}
      </Link>
    </article>
  );
}

function FooterCol({
  title,
  links,
}: {
  title: string;
  links: { href: string; label: string }[];
}) {
  return (
    <div className="flex min-w-[140px] flex-col gap-4">
      <p className="text-sm font-semibold text-[var(--landing-ink)]">{title}</p>
      {links.map((link) => (
        <Link key={link.label} href={link.href} className="text-[13px] text-[var(--landing-muted)] hover:text-[var(--landing-burgundy)]">
          {link.label}
        </Link>
      ))}
    </div>
  );
}
