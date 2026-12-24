"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { CalendarDays, Clock, MapPin, Check } from "lucide-react";
import type { InvitationSectionState, InvitationViewModel } from "../types";
import { useInvitationRsvp } from "../use-invitation-rsvp";
import { InvitationExtraSections } from "../InvitationExtraSections";
import { parseSchedule } from "../extra-section-config";
import { formatEventDateShort, formatVenueLocation, primaryVenueTime, venueTypeLabel } from "../format";
import { LANDING_FONTS, type LandingTheme } from "./landing-presets";
import { RsvpChangeAnswer, RsvpFormFooter } from "@/components/invitations/rsvp-extras";

const fade = {
  initial: { opacity: 0, y: 20 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" as const },
  transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] as const },
};

function cfgStr(section: InvitationSectionState, key: string, fallback = ""): string {
  const value = section.config[key];
  return typeof value === "string" && value.trim() ? value : fallback;
}

function cfgNum(section: InvitationSectionState, key: string, fallback: number): number {
  const value = section.config[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function cfgBool(section: InvitationSectionState, key: string, fallback: boolean): boolean {
  const value = section.config[key];
  return typeof value === "boolean" ? value : fallback;
}

function useCountdown(iso: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const diff = iso ? Math.max(0, new Date(iso).getTime() - now) : 0;
  return [
    { v: Math.floor(diff / 86400000), l: "days" },
    { v: Math.floor((diff / 3600000) % 24), l: "hours" },
    { v: Math.floor((diff / 60000) % 60), l: "minutes" },
    { v: Math.floor((diff / 1000) % 60), l: "seconds" },
  ];
}

function galleryClass(columns: number, index: number): string {
  if (columns <= 2) return "aspect-square";
  return index === 0 ? "aspect-square md:col-span-2 md:row-span-2" : "aspect-square";
}

export function EventLandingInvitation({
  data,
  theme,
}: {
  data: InvitationViewModel;
  theme: LandingTheme;
}) {
  const C = theme;
  const rsvp = useInvitationRsvp(data);
  const count = useCountdown(data.eventDate);
  const photo = data.coverImageUrl || data.gallery[0]?.url || C.fallbackPhoto;
  const overlayOpacity = Math.min(1, Math.max(0, cfgNum(data.sections.hero, "overlayOpacity", C.dark ? 0.55 : 0.35)));
  const overlay = `rgba(0,0,0,${overlayOpacity})`;
  const dateLabel = formatEventDateShort(data.eventDate, data.locale);
  const time = primaryVenueTime(data.venues);
  const venue = data.venues[0];
  const input = "w-full px-4 py-3 text-sm outline-none";
  const inputStyle = {
    backgroundColor: C.bg,
    color: C.text,
    border: `1px solid ${C.border}`,
    borderRadius: 4,
    ...LANDING_FONTS.body,
  };

  const showHero = data.sections.hero.enabled;
  const showCountdown = data.sections.countdown.enabled;
  const showWelcome = data.sections.welcome.enabled && Boolean(data.welcomeText);
  const showDetails = data.sections.details.enabled;
  const showVenue = data.sections.venue.enabled && data.venues.length > 0;
  const showGallery = data.sections.coupleGallery.enabled && data.gallery.length > 0;
  const showRsvp = data.sections.rsvp.enabled && data.rsvp.enabled;
  const showFooter = data.sections.footer.enabled;
  const schedule = parseSchedule(data.sections.details.config);
  const galleryColumns = Math.min(4, Math.max(2, cfgNum(data.sections.coupleGallery, "columns", 3)));
  const heroIntro = cfgStr(data.sections.hero, "intro") || data.description || data.welcomeText || C.categoryLabel;
  const extrasData = {
    ...data,
    sections: { ...data.sections, coupleGallery: { ...data.sections.coupleGallery, enabled: false } },
  };

  return (
    <div style={{ backgroundColor: C.bg, color: C.text, ...LANDING_FONTS.body, minHeight: "100vh" }}>
      {showHero ? (
        <section className="relative flex min-h-screen items-center justify-center overflow-hidden px-6 pt-16 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" className="absolute inset-0 size-full object-cover" />
          <div
            className="absolute inset-0"
            style={{ background: `linear-gradient(to bottom, ${overlay}, rgba(0,0,0,0.22) 40%, ${C.bg})` }}
          />
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            className="relative max-w-3xl"
          >
            <p className="mb-5 text-[10px] uppercase tracking-[0.6em] text-white/80" style={LANDING_FONTS.mono}>
              {data.eyebrow || C.defaultEyebrow}
            </p>
            <h1
              className="mb-5 font-normal leading-[1.02] text-white"
              style={{ ...LANDING_FONTS.display, fontSize: "clamp(2.8rem, 10vw, 6.4rem)" }}
            >
              {data.title}
            </h1>
            <p className="mb-8 text-[15px] text-white/75" style={LANDING_FONTS.body}>
              {heroIntro}
            </p>
            {dateLabel ? (
              <div
                className="inline-block rounded-full px-6 py-2.5 text-[10px] uppercase tracking-[0.45em] text-white"
                style={{ ...LANDING_FONTS.mono, border: "1px solid rgba(255,255,255,0.4)" }}
              >
                {dateLabel}
              </div>
            ) : null}
          </motion.div>
        </section>
      ) : (
        <header className="px-6 py-16 text-center">
          <p className="mb-4 text-[10px] uppercase tracking-[0.6em]" style={{ ...LANDING_FONTS.mono, color: C.accent }}>
            {data.eyebrow || C.defaultEyebrow}
          </p>
          <h1 className="font-normal" style={{ ...LANDING_FONTS.display, fontSize: "clamp(2.4rem, 8vw, 4.4rem)" }}>
            {data.title}
          </h1>
        </header>
      )}

      {showCountdown ? (
        <section className={`relative px-6 pb-16 ${showHero ? "-mt-10" : ""}`}>
          {cfgStr(data.sections.countdown, "heading") || cfgStr(data.sections.countdown, "label") ? (
            <p
              className="mb-6 text-center text-[10px] uppercase tracking-[0.5em]"
              style={{ ...LANDING_FONTS.mono, color: C.accent }}
            >
              {cfgStr(data.sections.countdown, "heading") || cfgStr(data.sections.countdown, "label")}
            </p>
          ) : null}
          <div className="mx-auto grid max-w-2xl grid-cols-4 gap-2 sm:gap-4">
            {count
              .filter((c) => c.l !== "seconds" || cfgBool(data.sections.countdown, "showSeconds", true))
              .map((c) => (
              <div
                key={c.l}
                className="rounded-md py-5 text-center"
                style={{ backgroundColor: C.card, border: `1px solid ${C.border}` }}
              >
                <div className="tabular-nums" style={{ ...LANDING_FONTS.display, fontSize: "clamp(1.4rem, 4vw, 2.4rem)" }}>
                  {/* The seconds move on between the server render and the browser. */}
                  <span suppressHydrationWarning>{String(c.v).padStart(2, "0")}</span>
                </div>
                <div className="mt-1 text-[9px] uppercase tracking-[0.35em]" style={{ ...LANDING_FONTS.mono, color: C.muted }}>
                  {c.l === "days"
                    ? cfgStr(data.sections.countdown, "daysLabel", "Ημέρες")
                    : c.l === "hours"
                      ? cfgStr(data.sections.countdown, "hoursLabel", "Ώρες")
                      : c.l === "minutes"
                        ? cfgStr(data.sections.countdown, "minutesLabel", "Λεπτά")
                        : cfgStr(data.sections.countdown, "secondsLabel", "Δευτ.")}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {showWelcome ? (
        <motion.section {...fade} className="mx-auto max-w-2xl px-6 py-14 text-center">
          <p className="mb-3 text-[10px] uppercase tracking-[0.5em]" style={{ ...LANDING_FONTS.mono, color: C.accent }}>
            {cfgStr(data.sections.welcome, "label") || cfgStr(data.sections.welcome, "heading", "Καλώς ήρθατε")}
          </p>
          {cfgStr(data.sections.welcome, "heading") && cfgStr(data.sections.welcome, "label") ? (
            <h2 className="mb-4 font-normal" style={{ ...LANDING_FONTS.display, fontSize: "clamp(1.6rem, 4vw, 2.2rem)" }}>
              {cfgStr(data.sections.welcome, "heading")}
            </h2>
          ) : null}
          <p className="text-[15px] leading-[1.85]" style={{ color: C.muted }}>
            {data.welcomeText}
          </p>
        </motion.section>
      ) : null}

      {showDetails ? (
        <section className="px-6 py-16" style={{ backgroundColor: C.surface }}>
          <div className="mx-auto max-w-5xl">
            <div className="mb-10 text-center">
              <p className="mb-3 text-[10px] uppercase tracking-[0.5em]" style={{ ...LANDING_FONTS.mono, color: C.accent }}>
                {cfgStr(data.sections.details, "label", "Λεπτομέρειες")}
              </p>
              <h2 className="font-normal" style={{ ...LANDING_FONTS.display, fontSize: "clamp(1.8rem, 4vw, 2.4rem)" }}>
                {cfgStr(data.sections.details, "heading", "Πότε & Πού")}
              </h2>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {[
                {
                  Icon: CalendarDays,
                  label: cfgStr(data.sections.details, "dateLabel", "Ημερομηνία"),
                  value: dateLabel || "—",
                  sub: data.dressCode
                    ? `${cfgStr(data.sections.details, "attireLabel", "Ενδυμασία")}: ${data.dressCode}`
                    : cfgStr(data.sections.details, "attireSub"),
                },
                {
                  Icon: Clock,
                  label: cfgStr(data.sections.details, "timeLabel", "Ώρα"),
                  value: time || "—",
                  sub: venue ? venueTypeLabel(venue.venueType, data.locale) : undefined,
                },
                {
                  Icon: MapPin,
                  label: cfgStr(data.sections.details, "placeLabel", "Τοποθεσία"),
                  value: venue?.name || "—",
                  sub: venue ? formatVenueLocation(venue.city, venue.address) : undefined,
                },
              ].map((d, i) => (
                <motion.div
                  key={d.label}
                  {...fade}
                  transition={{ ...fade.transition, delay: i * 0.08 }}
                  className="rounded-md p-7 text-center"
                  style={{ backgroundColor: C.card, border: `1px solid ${C.border}` }}
                >
                  <d.Icon size={20} style={{ color: C.accent, margin: "0 auto 14px" }} />
                  <p className="mb-2 text-[9px] uppercase tracking-[0.4em]" style={{ ...LANDING_FONTS.mono, color: C.muted }}>
                    {d.label}
                  </p>
                  <p className="mb-1 text-lg" style={LANDING_FONTS.display}>{d.value}</p>
                  {d.sub ? <p className="text-[13px]" style={{ color: C.muted }}>{d.sub}</p> : null}
                </motion.div>
              ))}
            </div>

            {schedule.length > 0 ? (
              <div className="mx-auto mt-12 max-w-xl space-y-4">
                {schedule.map((item) => (
                  <div
                    key={`${item.time}-${item.title}`}
                    className="flex gap-4 rounded-md p-4"
                    style={{ backgroundColor: C.card, border: `1px solid ${C.border}` }}
                  >
                    {item.time ? (
                      <p className="w-16 shrink-0 text-[11px] uppercase tracking-[0.2em]" style={{ ...LANDING_FONTS.mono, color: C.accent }}>
                        {item.time}
                      </p>
                    ) : null}
                    <div>
                      <p className="text-base" style={LANDING_FONTS.display}>{item.title}</p>
                      {item.description ? <p className="mt-1 text-[13px]" style={{ color: C.muted }}>{item.description}</p> : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {showVenue ? (
        <section className="px-6 py-16">
          <div className="mx-auto max-w-5xl">
            <div className="mb-10 text-center">
              <p className="mb-3 text-[10px] uppercase tracking-[0.5em]" style={{ ...LANDING_FONTS.mono, color: C.accent }}>
                {cfgStr(data.sections.venue, "label", "Τοποθεσία")}
              </p>
              <h2 className="font-normal" style={{ ...LANDING_FONTS.display, fontSize: "clamp(1.8rem, 4vw, 2.4rem)" }}>
                {cfgStr(data.sections.venue, "heading", "Πού")}
              </h2>
            </div>
            <div className={`grid gap-4 ${data.venues.length > 1 ? "md:grid-cols-2" : ""}`}>
              {data.venues.map((v) => (
                <div
                  key={v.id}
                  className="rounded-md p-7"
                  style={{ backgroundColor: C.card, border: `1px solid ${C.border}` }}
                >
                  <p className="mb-2 text-[9px] uppercase tracking-[0.4em]" style={{ ...LANDING_FONTS.mono, color: C.muted }}>
                    {venueTypeLabel(v.venueType, data.locale)}
                  </p>
                  <p className="mb-1 text-xl" style={LANDING_FONTS.display}>{v.name}</p>
                  <p className="text-[13px]" style={{ color: C.muted }}>{formatVenueLocation(v.city, v.address)}</p>
                  {v.time ? <p className="mt-2 text-sm" style={{ color: C.accent }}>{v.time}</p> : null}
                  {cfgBool(data.sections.venue, "showMap", true) && v.googleMapsUrl ? (
                    <a
                      href={v.googleMapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-4 inline-block text-[11px] uppercase tracking-[0.3em]"
                      style={{ ...LANDING_FONTS.mono, color: C.accent }}
                    >
                      {cfgStr(data.sections.venue, "mapsLabel", "Οδηγίες (Google Maps)")}
                    </a>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {showGallery ? (
        <section className="px-4 py-16">
          <div className="mb-8 text-center">
            <p className="mb-3 text-[10px] uppercase tracking-[0.5em]" style={{ ...LANDING_FONTS.mono, color: C.accent }}>
              {cfgStr(data.sections.coupleGallery, "label", "Φωτογραφίες")}
            </p>
            <h2 className="font-normal" style={{ ...LANDING_FONTS.display, fontSize: "clamp(1.8rem, 4vw, 2.4rem)" }}>
              {cfgStr(data.sections.coupleGallery, "heading", "Στιγμές")}
            </h2>
            {cfgStr(data.sections.coupleGallery, "hint") ? (
              <p className="mt-2 text-[13px]" style={{ color: C.muted }}>{cfgStr(data.sections.coupleGallery, "hint")}</p>
            ) : null}
          </div>
          <div
            className={`mx-auto grid max-w-5xl gap-2 ${
              galleryColumns >= 4 ? "grid-cols-2 md:grid-cols-4" : galleryColumns === 2 ? "grid-cols-2" : "grid-cols-2 md:grid-cols-3"
            }`}
          >
            {data.gallery.map((g, i) => (
              <div
                key={g.id}
                className={`overflow-hidden ${galleryClass(galleryColumns, i)}`}
                style={{ borderRadius: 6 }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={g.url} alt={g.altText ?? ""} className="size-full object-cover" />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <InvitationExtraSections
        data={extrasData}
        colors={{ bg: C.surface, card: C.card, accent: C.accent, text: C.text, muted: C.muted, border: C.border }}
        fontDisplay={LANDING_FONTS.display}
        fontLabel={LANDING_FONTS.mono}
      />

      {showRsvp ? (
        <section className="px-6 py-20">
          <div className="mx-auto max-w-md">
            <div className="mb-10 text-center">
              <p className="mb-3 text-[10px] uppercase tracking-[0.5em]" style={{ ...LANDING_FONTS.mono, color: C.accent }}>
                {cfgStr(data.sections.rsvp, "label", "Επιβεβαίωση")}
              </p>
              <h2 className="font-normal" style={{ ...LANDING_FONTS.display, fontSize: "clamp(1.8rem, 4vw, 2.4rem)" }}>
                {cfgStr(data.sections.rsvp, "heading", "RSVP")}
              </h2>
              {cfgStr(data.sections.rsvp, "description") ? (
                <p className="mt-3 text-[14px]" style={{ color: C.muted }}>{cfgStr(data.sections.rsvp, "description")}</p>
              ) : null}
              {data.rsvpDeadline ? (
                <p className="mt-2 text-[11px] uppercase tracking-[0.25em]" style={{ ...LANDING_FONTS.mono, color: C.accent }}>
                  {data.rsvpDeadline}
                </p>
              ) : null}
            </div>
            {rsvp.submitted ? (
              <div className="rounded-md py-12 text-center" style={{ backgroundColor: C.card, border: `1px solid ${C.border}` }}>
                <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full" style={{ backgroundColor: C.accent }}>
                  <Check size={20} color="#fff" />
                </div>
                <p className="text-xl" style={LANDING_FONTS.display}>
                  {cfgStr(data.sections.rsvp, "successTitle", "Σας ευχαριστούμε!")}
                </p>
                {cfgStr(data.sections.rsvp, "successText") ? (
                  <p className="mt-2 text-sm" style={{ color: C.muted }}>{cfgStr(data.sections.rsvp, "successText")}</p>
                ) : null}
                <RsvpChangeAnswer onChange={rsvp.canChange ? rsvp.change : undefined} />
              </div>
            ) : (
              <form onSubmit={rsvp.submit} className="space-y-4 rounded-md p-6" style={{ backgroundColor: C.card, border: `1px solid ${C.border}` }}>
                <input
                  className={input}
                  style={inputStyle}
                  placeholder={cfgStr(data.sections.rsvp, "nameLabel", "Ονοματεπώνυμο")}
                  value={rsvp.name}
                  onChange={(e) => rsvp.setName(e.target.value)}
                  required
                />
                <div className="grid grid-cols-2 gap-2">
                  {([
                    ["yes", cfgStr(data.sections.rsvp, "attendingYes", "Θα έρθω")],
                    ["no", cfgStr(data.sections.rsvp, "attendingNo", "Δεν μπορώ")],
                  ] as const).map(([v, l]) => (
                    <button
                      type="button"
                      key={v}
                      onClick={() => rsvp.setAttending(v)}
                      className="py-3 text-sm"
                      style={{
                        borderRadius: 4,
                        border: `1px solid ${rsvp.attending === v ? C.accent : C.border}`,
                        backgroundColor: rsvp.attending === v ? C.accent : "transparent",
                        color: rsvp.attending === v ? "#fff" : C.text,
                      }}
                    >
                      {l}
                    </button>
                  ))}
                </div>
                {rsvp.error ? <p className="text-sm text-red-500">{rsvp.error}</p> : null}
                <RsvpFormFooter rsvp={rsvp} />
                <button
                  type="submit"
                  disabled={rsvp.submitting || data.isPreview}
                  className="w-full py-3.5 text-[11px] uppercase tracking-[0.4em] text-white"
                  style={{ ...LANDING_FONTS.mono, backgroundColor: C.accent, borderRadius: 4 }}
                >
                  {cfgStr(data.sections.rsvp, "submitLabel", "Αποστολή")}
                </button>
              </form>
            )}
          </div>
        </section>
      ) : null}

      {showFooter ? (
        <footer className="border-t py-14 text-center" style={{ borderColor: C.border }}>
          <p className="mb-2 italic text-xl" style={{ ...LANDING_FONTS.display, color: C.accent }}>
            {data.footerText || data.title}
          </p>
          <p className="text-[9px] uppercase tracking-[0.45em]" style={{ ...LANDING_FONTS.mono, color: C.muted }}>
            YIDO
          </p>
        </footer>
      ) : null}
    </div>
  );
}
