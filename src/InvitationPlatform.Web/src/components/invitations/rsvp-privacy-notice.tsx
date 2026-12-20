/**
 * Privacy notice shown above every RSVP submit button (backlog §2.7). Guests are not YIDO
 * customers, so they are told plainly who sees their answer and when it is deleted.
 * Colours inherit from the template.
 */
export function RsvpPrivacyNotice({ className = "" }: { className?: string }) {
  return (
    <p className={`text-xs leading-relaxed opacity-90 ${className}`}>
      Τα στοιχεία σας και ό,τι γράψετε (π.χ. διατροφικές ανάγκες) τα βλέπουν μόνο οι διοργανωτές της εκδήλωσης και
      διαγράφονται μαζί με αυτήν.{" "}
      <a href="/privacy#rsvp" target="_blank" rel="noopener" className="underline underline-offset-2">
        Πολιτική απορρήτου
      </a>
    </p>
  );
}
