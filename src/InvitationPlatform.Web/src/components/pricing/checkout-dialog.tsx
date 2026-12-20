"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ApiError, getApiErrorCode, getApiErrorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

interface Quote {
  packageName: string;
  isUpgrade: boolean;
  price: number;
  alreadyPaid: number;
  total: number;
  net: number;
  vat: number;
  vatRate: number;
  withdrawalWaiverText: string;
}

const ERRORS: Record<string, string> = {
  country_not_supported: "Προς το παρόν το YIDO διατίθεται μόνο σε πελάτες στην Ελλάδα.",
  invalid_vat_number: "Το ΑΦΜ δεν είναι έγκυρο. Ελέγξτε τα 9 ψηφία.",
  invoice_details_required: "Για τιμολόγιο χρειάζονται επωνυμία, ΔΟΥ και διεύθυνση.",
  billing_name_required: "Γράψτε το όνομα για την απόδειξη.",
  terms_required: "Αποδεχτείτε τους όρους χρήσης για να συνεχίσετε.",
  waiver_required: "Επιβεβαιώστε ότι η υπηρεσία ξεκινά αμέσως.",
};

const euro = (value: number) =>
  value.toLocaleString("el-GR", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });

/** Last step before paying (backlog §2.3): price with VAT, billing details and the required consents. */
export function CheckoutDialog({
  eventId,
  packageId,
  onClose,
}: {
  eventId: string;
  packageId: string;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [country, setCountry] = useState("GR");
  const [name, setName] = useState(`${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim());
  const [wantsInvoice, setWantsInvoice] = useState(false);
  const [invoice, setInvoice] = useState({ companyName: "", vatNumber: "", taxOffice: "", address: "" });
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptWaiver, setAcceptWaiver] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<Quote>(`/api/v1/checkout/quote?eventId=${eventId}&packageId=${packageId}`)
      .then((q) => !cancelled && setQuote(q))
      .catch(() => !cancelled && setError("Δεν φορτώθηκε η τιμή. Κλείστε το παράθυρο και δοκιμάστε ξανά."));
    return () => {
      cancelled = true;
    };
  }, [eventId, packageId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await api<{ checkoutUrl: string }>("/api/v1/checkout/create-session", {
        method: "POST",
        body: JSON.stringify({
          eventId,
          packageId,
          acceptTerms,
          acceptWithdrawalWaiver: acceptWaiver,
          billing: { country, name, wantsInvoice, ...(wantsInvoice ? invoice : {}) },
        }),
      });
      // Stay busy: the browser is leaving for the payment page.
      window.location.href = result.checkoutUrl;
    } catch (err) {
      const known = err instanceof ApiError ? ERRORS[getApiErrorCode(err) ?? ""] : undefined;
      setError(known ?? (err instanceof ApiError ? getApiErrorMessage(err) : "Η αγορά δεν ξεκίνησε. Δοκιμάστε ξανά."));
      setBusy(false);
    }
  };

  const input =
    "h-11 w-full rounded-lg border border-[#EDE8E3] bg-white px-3.5 text-sm text-[#1C1516] outline-none focus:border-[#C4993D] focus:ring-1 focus:ring-[#C4993D]";
  const label = "mb-1.5 block text-sm font-medium text-[#1C1516]";
  const check = "mt-0.5 size-[18px] shrink-0 accent-[#C4993D]";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkout-title"
        className="max-h-[92dvh] w-full max-w-lg space-y-5 overflow-y-auto rounded-2xl border border-[#EDE8E3] bg-white p-5 text-[#1C1516] shadow-lg sm:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="checkout-title" className="font-display text-2xl">
            {quote ? `${quote.isUpgrade ? "Αναβάθμιση σε" : "Πακέτο"} ${quote.packageName}` : "Αγορά πακέτου"}
          </h2>
          <button type="button" onClick={onClose} aria-label="Κλείσιμο" className="size-10 shrink-0 text-lg text-[#6E6263] hover:text-[#1C1516]">
            ✕
          </button>
        </div>

        {quote ? (
          <dl className="space-y-1.5 rounded-lg bg-[#F9F8F6] p-4 text-sm">
            {quote.isUpgrade ? (
              <>
                <Row label={`Τιμή ${quote.packageName}`} value={euro(quote.price)} />
                <Row label="Έχετε ήδη πληρώσει" value={`−${euro(quote.alreadyPaid)}`} />
              </>
            ) : null}
            <div className="flex justify-between gap-4 text-base font-bold">
              <dt>Σύνολο</dt>
              <dd className="tabular-nums">{euro(quote.total)}</dd>
            </div>
            <Row label={`Περιλαμβάνει ΦΠΑ ${Math.round(quote.vatRate * 100)}%`} value={euro(quote.vat)} />
          </dl>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="billing-name" className={label}>Ονοματεπώνυμο</label>
            <input id="billing-name" required autoComplete="name" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} className={input} />
          </div>
          <div>
            <label htmlFor="billing-country" className={label}>Χώρα</label>
            <select id="billing-country" autoComplete="country" value={country} onChange={(e) => setCountry(e.target.value)} className={input}>
              <option value="GR">Ελλάδα</option>
              <option value="OTHER">Άλλη χώρα</option>
            </select>
          </div>
        </div>
        {country !== "GR" ? (
          <p className="rounded-lg bg-[#FFF3E0] px-3.5 py-2.5 text-sm text-[#8A4700]">{ERRORS.country_not_supported}</p>
        ) : null}

        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <input type="checkbox" checked={wantsInvoice} onChange={(e) => setWantsInvoice(e.target.checked)} className={check} />
          Θέλω τιμολόγιο για επιχείρηση
        </label>
        {wantsInvoice ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="invoice-company" className={label}>Επωνυμία</label>
              <input id="invoice-company" required autoComplete="organization" maxLength={200} value={invoice.companyName} onChange={(e) => setInvoice({ ...invoice, companyName: e.target.value })} className={input} />
            </div>
            <div>
              <label htmlFor="invoice-afm" className={label}>ΑΦΜ</label>
              <input id="invoice-afm" required inputMode="numeric" pattern="[0-9]{9}" title="9 ψηφία" maxLength={9} value={invoice.vatNumber} onChange={(e) => setInvoice({ ...invoice, vatNumber: e.target.value })} className={input} />
            </div>
            <div>
              <label htmlFor="invoice-doy" className={label}>ΔΟΥ</label>
              <input id="invoice-doy" required maxLength={100} value={invoice.taxOffice} onChange={(e) => setInvoice({ ...invoice, taxOffice: e.target.value })} className={input} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="invoice-address" className={label}>Διεύθυνση, ΤΚ, πόλη</label>
              <input id="invoice-address" required autoComplete="street-address" maxLength={300} value={invoice.address} onChange={(e) => setInvoice({ ...invoice, address: e.target.value })} className={input} />
            </div>
          </div>
        ) : null}

        <div className="space-y-3 border-t border-[#EDE8E3] pt-5 text-sm leading-relaxed">
          <label className="flex cursor-pointer items-start gap-2.5">
            <input type="checkbox" required checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} className={check} />
            <span>
              Αποδέχομαι τους{" "}
              <Link href="/terms" target="_blank" className="font-semibold text-[#8A661C] underline">όρους χρήσης</Link> και την{" "}
              <Link href="/refunds" target="_blank" className="font-semibold text-[#8A661C] underline">πολιτική επιστροφών</Link>.
            </span>
          </label>
          {quote ? (
            <label className="flex cursor-pointer items-start gap-2.5">
              <input type="checkbox" required checked={acceptWaiver} onChange={(e) => setAcceptWaiver(e.target.checked)} className={check} />
              <span>{quote.withdrawalWaiverText}</span>
            </label>
          ) : null}
        </div>

        {error ? <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p> : null}

        <button
          type="submit"
          disabled={busy || !quote || country !== "GR"}
          className="h-12 w-full rounded-lg bg-[#4A1221] text-sm font-semibold text-white transition-colors hover:bg-[#3A0E1A] disabled:opacity-50"
        >
          {busy ? "Μεταφορά στην πληρωμή..." : quote ? `Πληρωμή ${euro(quote.total)}` : "Φόρτωση..."}
        </button>
      </form>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 text-[#6E6263]">
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
