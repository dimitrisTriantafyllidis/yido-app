/**
 * Remembers, in this browser only, that a guest answered an invitation, so they can change the
 * answer later without an account. The token is the secret the API gives back for that one RSVP.
 * Personal links (?t=...) are kept apart, so two guests can answer from the same device.
 */
export interface RememberedRsvp {
  updateToken: string;
  name: string;
  attending: boolean;
}

const keyFor = (slug: string, inviteToken?: string | null) => `yido-rsvp:${slug}:${inviteToken ?? ""}`;

export function readRsvp(slug: string, inviteToken?: string | null): RememberedRsvp | null {
  try {
    const raw = window.localStorage.getItem(keyFor(slug, inviteToken));
    const value = raw ? (JSON.parse(raw) as RememberedRsvp) : null;
    return value?.updateToken ? value : null;
  } catch {
    return null;
  }
}

export function rememberRsvp(slug: string, inviteToken: string | null | undefined, value: RememberedRsvp) {
  try {
    window.localStorage.setItem(keyFor(slug, inviteToken), JSON.stringify(value));
  } catch {
    // Storage blocked: the guest can still change the answer until they leave the page.
  }
}

export function forgetRsvp(slug: string, inviteToken?: string | null) {
  try {
    window.localStorage.removeItem(keyFor(slug, inviteToken));
  } catch {
    // ignore
  }
}
