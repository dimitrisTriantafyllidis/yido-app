/**
 * Legal document version (backlog §2.7). Keep in sync with `Legal:TermsVersion` in the API's
 * appsettings.json: the API stores that value with every sign-up and order.
 * Change both whenever the terms, privacy, cookies or refunds pages change.
 */
export const LEGAL_VERSION = "2026-11-29-draft";
export const LEGAL_UPDATED = "29/11/2026";

/**
 * Company details for the legal pages. Placeholders until the I.K.E. details are final
 * (backlog §0): fill them in before publishing the pages.
 */
export const COMPANY = {
  name: "[Επωνυμία Ι.Κ.Ε.]",
  brand: "YIDO",
  vat: "[ΑΦΜ]",
  taxOffice: "[ΔΟΥ]",
  gemi: "[Αριθμός ΓΕΜΗ]",
  address: "[Διεύθυνση έδρας]",
  email: "hello@yido.gr",
  privacyEmail: "privacy@yido.gr",
} as const;

/** Everything is still a draft until the lawyer signs off. */
export const LEGAL_IS_DRAFT = LEGAL_VERSION.endsWith("-draft");
