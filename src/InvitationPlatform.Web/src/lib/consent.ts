/**
 * Cookie / analytics consent (backlog §2.7). Stored only in this browser. Bump CONSENT_VERSION
 * when the cookies policy changes so everyone is asked again.
 */
const KEY = "yido-consent";
const CONSENT_VERSION = 1;
export const OPEN_CONSENT_EVENT = "yido:open-consent";
export const CONSENT_CHANGED_EVENT = "yido:consent-changed";

export interface Consent {
  analytics: boolean;
  version: number;
  decidedAt: string;
}

export function readConsent(): Consent | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Consent;
    return parsed.version === CONSENT_VERSION ? parsed : null;
  } catch {
    return null;
  }
}

export function saveConsent(analytics: boolean): Consent {
  const consent: Consent = { analytics, version: CONSENT_VERSION, decidedAt: new Date().toISOString() };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(consent));
  } catch {
    // Private mode or blocked storage: the choice holds for this page view only.
  }
  window.dispatchEvent(new CustomEvent(CONSENT_CHANGED_EVENT, { detail: consent }));
  return consent;
}

export function openConsentSettings() {
  window.dispatchEvent(new Event(OPEN_CONSENT_EVENT));
}
