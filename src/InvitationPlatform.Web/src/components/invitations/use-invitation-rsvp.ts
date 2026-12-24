"use client";

import { useCallback, useEffect, useState } from "react";
import { forgetRsvp, readRsvp, rememberRsvp } from "@/lib/rsvp-memory";
import { TURNSTILE_ENABLED } from "@/components/auth/form-turnstile";
import type { InvitationViewModel } from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000";

/** RSVP state shared by every template: first answer, and changing it later. */
export function useInvitationRsvp(data: InvitationViewModel) {
  const { slug, isPreview, isDemo = false } = data;
  const inviteToken = data.rsvp.inviteToken;
  const [name, setName] = useState(data.rsvp.guestName ?? "");
  const [attending, setAttending] = useState<"yes" | "no" | "">("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [updateToken, setUpdateToken] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileKey, setTurnstileKey] = useState(0);

  useEffect(() => {
    if (isPreview || isDemo || !slug) return;
    const previous = readRsvp(slug, inviteToken);
    if (!previous) return;
    // Browser storage can only be read after mount (it does not exist on the server).
    /* eslint-disable react-hooks/set-state-in-effect */
    setUpdateToken(previous.updateToken);
    setName(previous.name);
    setAttending(previous.attending ? "yes" : "no");
    setSubmitted(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [slug, inviteToken, isPreview, isDemo]);

  const onTurnstileToken = useCallback((token: string | null) => setTurnstileToken(token), []);

  // Changing an answer uses its secret token, so the bot check is only for new answers.
  const needsTurnstile = TURNSTILE_ENABLED && !isPreview && !isDemo && !updateToken;

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isPreview) return;
    if (!name.trim() || !attending) {
      setError("Γράψτε το όνομά σας και επιλέξτε αν θα έρθετε.");
      return;
    }
    if (isDemo) {
      setError("");
      setSubmitted(true);
      return;
    }
    if (needsTurnstile && !turnstileToken) {
      setError("Ολοκληρώστε τον έλεγχο ασφαλείας.");
      return;
    }
    setSubmitting(true);
    setError("");
    const answer = {
      publicGuestName: name.trim(),
      attendingReception: attending === "yes",
      attendingCeremony: attending === "yes",
    };
    try {
      const res = updateToken
        ? await fetch(`${API_BASE}/api/v1/public/rsvp/${updateToken}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(answer),
          })
        : await fetch(`${API_BASE}/api/v1/public/rsvp`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...answer,
              eventSlug: slug,
              inviteToken,
              adultCount: 1,
              childrenCount: 0,
              turnstileToken,
            }),
          });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        if (updateToken && res.status === 404) {
          // The host removed the old answer: start again with a new one.
          forgetRsvp(slug, inviteToken);
          setUpdateToken(null);
          throw new Error("Η προηγούμενη απάντηση δεν υπάρχει πια. Στείλτε την ξανά.");
        }
        if (res.status === 429) throw new Error("Πολλές προσπάθειες. Δοκιμάστε ξανά σε ένα λεπτό.");
        throw new Error(body?.title ?? "Σφάλμα");
      }
      const token = (body?.updateToken as string | undefined) ?? updateToken;
      if (token) {
        setUpdateToken(token);
        rememberRsvp(slug, inviteToken, { updateToken: token, name: name.trim(), attending: attending === "yes" });
      }
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Σφάλμα. Δοκιμάστε ξανά.");
    } finally {
      // Turnstile tokens work once: always fetch a new one for the next try.
      setTurnstileToken(null);
      setTurnstileKey((k) => k + 1);
      setSubmitting(false);
    }
  };

  return {
    name,
    setName,
    attending,
    setAttending,
    submitted,
    submitting,
    error,
    submit,
    canChange: submitted && (isDemo || !!updateToken),
    isDemo,
    change: () => {
      setError("");
      setSubmitted(false);
    },
    needsTurnstile,
    turnstileKey,
    onTurnstileToken,
  };
}

export type InvitationRsvp = ReturnType<typeof useInvitationRsvp>;
