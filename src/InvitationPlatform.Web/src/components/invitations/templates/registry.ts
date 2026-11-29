import type { ComponentType } from "react";
import type { InvitationStyleId, InvitationViewModel, WeddingStyleId } from "../types";
import { RusticInvitation } from "./RusticInvitation";
import { BohoInvitation } from "./BohoInvitation";
import { MinimalInvitation } from "./MinimalInvitation";
import { VintageInvitation } from "./VintageInvitation";
import { ElegantInvitation } from "./ElegantInvitation";
import { FloralRomanceInvitation } from "./FloralRomanceInvitation";
import { BotanicalWreathInvitation } from "./BotanicalWreathInvitation";
import { DustyBlueInvitation } from "./DustyBlueInvitation";
import { GreenGoldInvitation } from "./GreenGoldInvitation";
import { GeometricFloralInvitation } from "./GeometricFloralInvitation";
import { VideoInvitation } from "./VideoInvitation";
import { BaptismInvitation } from "./BaptismInvitation";
import { BirthdayInvitation } from "./BirthdayInvitation";
import {
  AnniversaryInvitation,
  BabyShowerInvitation,
  ConferenceInvitation,
  CorporateInvitation,
  EngagementInvitation,
  GraduationInvitation,
  HolidayInvitation,
  KidsPartyInvitation,
  NameDayInvitation,
} from "./landing-wrappers";

export const INVITATION_TEMPLATE_COMPONENTS: Record<
  InvitationStyleId,
  ComponentType<{ data: InvitationViewModel }>
> = {
  rustic: RusticInvitation,
  boho: BohoInvitation,
  minimal: MinimalInvitation,
  vintage: VintageInvitation,
  elegant: ElegantInvitation,
  floral: FloralRomanceInvitation,
  wreath: BotanicalWreathInvitation,
  dusty: DustyBlueInvitation,
  greengold: GreenGoldInvitation,
  geometric: GeometricFloralInvitation,
  video: VideoInvitation,
  baptism: BaptismInvitation,
  birthday: BirthdayInvitation,
  corporate: CorporateInvitation,
  conference: ConferenceInvitation,
  engagement: EngagementInvitation,
  graduation: GraduationInvitation,
  anniversary: AnniversaryInvitation,
  babyshower: BabyShowerInvitation,
  holiday: HolidayInvitation,
  nameday: NameDayInvitation,
  kidsparty: KidsPartyInvitation,
};

export const WEDDING_TEMPLATE_COMPONENTS = Object.fromEntries(
  (
    [
      "rustic",
      "boho",
      "minimal",
      "vintage",
      "elegant",
      "floral",
      "wreath",
      "dusty",
      "greengold",
      "geometric",
      "video",
    ] as const
  ).map((id) => [id, INVITATION_TEMPLATE_COMPONENTS[id]])
) as Record<WeddingStyleId, ComponentType<{ data: InvitationViewModel }>>;
