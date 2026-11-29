"use client";

import type { InvitationViewModel } from "../types";
import { EventLandingInvitation } from "./EventLandingInvitation";
import { LANDING_THEMES } from "./landing-presets";

export function VideoInvitation({ data }: { data: InvitationViewModel }) {
  return <EventLandingInvitation data={data} theme={LANDING_THEMES.video} />;
}
