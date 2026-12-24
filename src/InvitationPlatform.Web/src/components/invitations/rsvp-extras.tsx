"use client";

import { FormTurnstile } from "@/components/auth/form-turnstile";
import { RsvpPrivacyNotice } from "./rsvp-privacy-notice";
import type { InvitationRsvp } from "./use-invitation-rsvp";

/** Goes above the submit button of every template's RSVP form: bot check and privacy notice. */
export function RsvpFormFooter({ rsvp }: { rsvp: InvitationRsvp }) {
  return (
    <>
      {rsvp.needsTurnstile ? <FormTurnstile key={rsvp.turnstileKey} onToken={rsvp.onTurnstileToken} /> : null}
      {rsvp.isDemo ? (
        <p className="mb-3 text-center text-xs leading-relaxed opacity-90">
          Αυτό είναι demo. Η απάντησή σας δεν αποστέλλεται και δεν αποθηκεύεται.
        </p>
      ) : (
        <RsvpPrivacyNotice className="mb-3 text-center" />
      )}
    </>
  );
}

/** Goes in the thank-you message. Colours inherit from the template. */
export function RsvpChangeAnswer({ onChange }: { onChange?: () => void }) {
  if (!onChange) return null;
  return (
    <button
      type="button"
      onClick={onChange}
      className="mt-4 inline-flex min-h-11 cursor-pointer items-center px-3 text-sm underline underline-offset-4 opacity-90 hover:opacity-100"
    >
      Αλλαγή απάντησης
    </button>
  );
}
