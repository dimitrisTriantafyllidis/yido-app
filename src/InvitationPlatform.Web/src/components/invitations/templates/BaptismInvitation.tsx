"use client";

import { Feather } from "lucide-react";
import type { InvitationViewModel } from "../types";
import { EventLandingInvitation } from "./EventLandingInvitation";
import { LANDING_THEMES } from "./landing-presets";

export function BaptismInvitation({ data }: { data: InvitationViewModel }) {
  const theme = LANDING_THEMES.baptism;
  return (
    <div className="relative">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center pt-10"
        aria-hidden
      >
        <Feather size={28} style={{ color: theme.accent }} />
      </div>
      <EventLandingInvitation data={data} theme={theme} />
    </div>
  );
}
