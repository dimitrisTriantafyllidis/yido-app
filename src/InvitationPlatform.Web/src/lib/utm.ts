/**
 * First-touch campaign tracking (backlog §2.8). The UTM values from the first visit are kept in
 * this browser only after the visitor accepts analytics, and are sent once with sign-up.
 */
const KEY = "yido-utm";
const FIELDS = ["utm_source", "utm_medium", "utm_campaign"] as const;

export interface Utm {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
}

/** Call only when analytics consent is given. Keeps the first campaign seen, never overwrites it. */
export function captureFirstTouchUtm() {
  try {
    if (window.localStorage.getItem(KEY)) return;
    const params = new URLSearchParams(window.location.search);
    const found = Object.fromEntries(
      FIELDS.map((f) => [f, params.get(f)?.slice(0, 100)]).filter(([, v]) => v)
    );
    if (Object.keys(found).length > 0) window.localStorage.setItem(KEY, JSON.stringify(found));
  } catch {
    // Storage blocked: nothing to remember.
  }
}

export function readFirstTouchUtm(): Utm {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return {};
    const v = JSON.parse(raw) as Record<string, string>;
    return { utmSource: v.utm_source, utmMedium: v.utm_medium, utmCampaign: v.utm_campaign };
  } catch {
    return {};
  }
}

/** Forget the stored campaign (consent withdrawn). */
export function clearFirstTouchUtm() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
