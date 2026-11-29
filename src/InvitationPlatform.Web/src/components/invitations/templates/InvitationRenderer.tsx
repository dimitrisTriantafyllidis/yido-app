"use client";

import "../template-fonts";

import type { InvitationViewModel } from "../types";
import { INVITATION_TEMPLATE_COMPONENTS } from "./registry";

export function InvitationRenderer({ data }: { data: InvitationViewModel }) {
  const Template = INVITATION_TEMPLATE_COMPONENTS[data.styleId];
  return <Template data={data} />;
}
