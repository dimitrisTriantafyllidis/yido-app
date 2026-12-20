import type { Metadata } from "next";
import { LegalPage, Section } from "@/components/legal/legal-page";
import { CookieSettingsButton } from "@/components/consent/cookie-settings-button";

export const metadata: Metadata = { title: "Cookies | YIDO" };

export default function CookiesPage() {
  return (
    <LegalPage title="Πολιτική cookies">
      <Section title="1. Απαραίτητα">
        <p>Χρειάζονται για να λειτουργεί ο ιστότοπος και δεν μπορούν να απενεργοποιηθούν:</p>
        <ul className="list-disc space-y-1 pl-6">
          <li>
            <code>yido.auth</code>: κρατά τη σύνδεσή σας στον λογαριασμό (έως 8 ώρες χωρίς χρήση, ή περισσότερο αν
            επιλέξετε «Να με θυμάσαι»).
          </li>
          <li>
            <code>yido-consent</code> (τοπική αποθήκευση του browser): θυμάται την επιλογή σας για τα cookies.
          </li>
          <li>
            <code>yido-rsvp</code> (τοπική αποθήκευση του browser): αν απαντήσετε σε πρόσκληση, σας επιτρέπει να
            αλλάξετε την απάντησή σας αργότερα από την ίδια συσκευή.
          </li>
          <li>Cloudflare Turnstile: ελέγχει ότι δεν είστε bot σε φόρμες όπως εγγραφή και RSVP.</li>
        </ul>
      </Section>

      <Section title="2. Στατιστικά (με τη συγκατάθεσή σας)">
        <p>
          Χρησιμοποιούμε το Plausible Analytics για να μετράμε επισκέψεις στις σελίδες του YIDO. Δεν βάζει cookies,
          δεν σας παρακολουθεί σε άλλους ιστότοπους και δεν κρατά τη διεύθυνση IP σας. Παρ&apos; όλα αυτά φορτώνεται
          μόνο αν το αποδεχτείτε.
        </p>
        <p>Οι ίδιες οι προσκλήσεις (σελίδες /e/…) δεν φορτώνουν ποτέ στατιστικά.</p>
      </Section>

      <Section title="3. Αλλαγή επιλογής">
        <p>Μπορείτε να αλλάξετε την επιλογή σας οποτεδήποτε:</p>
        <CookieSettingsButton className="rounded-lg border border-[#4A1221] px-4 py-2 text-sm font-semibold text-[#4A1221] hover:bg-[#4A1221] hover:text-white" />
      </Section>
    </LegalPage>
  );
}
