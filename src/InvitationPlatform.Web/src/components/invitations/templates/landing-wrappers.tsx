"use client";

import type { InvitationViewModel } from "../types";
import { EventLandingInvitation } from "./EventLandingInvitation";
import { LANDING_THEMES } from "./landing-presets";

function wrap(key: keyof typeof LANDING_THEMES) {
  return function LandingStyle({ data }: { data: InvitationViewModel }) {
    return <EventLandingInvitation data={data} theme={LANDING_THEMES[key]} />;
  };
}

export const CorporateInvitation = wrap("corporate");
export const ConferenceInvitation = wrap("conference");
export const EngagementInvitation = wrap("engagement");
export const GraduationInvitation = wrap("graduation");
export const AnniversaryInvitation = wrap("anniversary");
export const BabyShowerInvitation = wrap("babyshower");
export const HolidayInvitation = wrap("holiday");
export const NameDayInvitation = wrap("nameday");
export const KidsPartyInvitation = wrap("kidsparty");
