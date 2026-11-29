"use client";

import { useCallback } from "react";
import { Turnstile } from "@/components/ui/Turnstile";

export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
/** Without a site key (local development) the API does not ask for a token either. */
export const TURNSTILE_ENABLED = TURNSTILE_SITE_KEY.length > 0;

/** Cloudflare Turnstile for sign-up, login, password reset and the waitlist (backlog §2.9). */
export function FormTurnstile({ onToken }: { onToken: (token: string | null) => void }) {
  const onVerify = useCallback((token: string) => onToken(token), [onToken]);
  const onExpire = useCallback(() => onToken(null), [onToken]);
  if (!TURNSTILE_ENABLED) return null;
  return (
    <div className="flex justify-center">
      <Turnstile siteKey={TURNSTILE_SITE_KEY} onVerify={onVerify} onExpire={onExpire} onError={onExpire} />
    </div>
  );
}
