import type { InvitationStyleId, InvitationViewModel } from "./types";
import { LANDING_THEMES } from "./templates/landing-presets";

const off = { enabled: false, config: {} };
const on = { enabled: true, config: {} };

const WEDDING_SAMPLES: Partial<Record<InvitationStyleId, { title: string; photo: string }>> = {
  rustic: { title: "Μαρία & Γιώργος", photo: "https://images.unsplash.com/photo-1519741497674-611481863552?w=900&h=1200&fit=crop&auto=format" },
  boho: { title: "Ελένη & Νίκος", photo: "https://images.unsplash.com/photo-1522673607200-164d1b6ce486?w=900&h=1200&fit=crop&auto=format" },
  minimal: { title: "Άννα & Δημήτρης", photo: "https://images.unsplash.com/photo-1464366400600-7168b8af9bc3?w=900&h=1200&fit=crop&auto=format" },
  vintage: { title: "Ιωάννα & Κώστας", photo: "https://images.unsplash.com/photo-1556337137-c7de215dfa78?w=900&h=1200&fit=crop&auto=format" },
  elegant: { title: "Σοφία & Αλέξανδρος", photo: "https://images.unsplash.com/photo-1519225421980-715cb0215aed?w=900&h=1200&fit=crop&auto=format" },
  floral: { title: "Κατερίνα & Πέτρος", photo: "https://images.unsplash.com/photo-1520854221256-1744189951c6?w=900&h=1200&fit=crop&auto=format" },
  wreath: { title: "Μαρίνα & Θοδωρής", photo: "https://images.unsplash.com/photo-1460978812857-470ed1c77af0?w=900&h=1200&fit=crop&auto=format" },
  dusty: { title: "Νατάσα & Γιάννης", photo: "https://images.unsplash.com/photo-1529636798458-92182e662485?w=900&h=1200&fit=crop&auto=format" },
  greengold: { title: "Χριστίνα & Μάριος", photo: "https://images.unsplash.com/photo-1511285560929-80b456fe9cab?w=900&h=1200&fit=crop&auto=format" },
  geometric: { title: "Δέσποινα & Λευτέρης", photo: "https://images.unsplash.com/photo-1606216794074-735e91aa2c92?w=900&h=1200&fit=crop&auto=format" },
  video: { title: "Μαρία & Γιώργος", photo: "https://images.unsplash.com/photo-1737682599438-319b61711b5f?w=900&h=1200&fit=crop&auto=format" },
  baptism: { title: "Ο μικρός Αντώνης", photo: LANDING_THEMES.baptism.fallbackPhoto },
  birthday: { title: "Άννα · 30", photo: LANDING_THEMES.birthday.fallbackPhoto },
  corporate: { title: "YIDO Summit", photo: LANDING_THEMES.corporate.fallbackPhoto },
  conference: { title: "Design Days", photo: LANDING_THEMES.conference.fallbackPhoto },
  engagement: { title: "Ελένη & Νίκος", photo: LANDING_THEMES.engagement.fallbackPhoto },
  graduation: { title: "Αποφοίτηση 2027", photo: LANDING_THEMES.graduation.fallbackPhoto },
  anniversary: { title: "25 Χρόνια Μαζί", photo: LANDING_THEMES.anniversary.fallbackPhoto },
  babyshower: { title: "Καλωσόρισμα", photo: LANDING_THEMES.babyshower.fallbackPhoto },
  holiday: { title: "Χαρούμενες Γιορτές", photo: LANDING_THEMES.holiday.fallbackPhoto },
  nameday: { title: "Ελένη", photo: LANDING_THEMES.nameday.fallbackPhoto },
  kidsparty: { title: "Λέων · 6", photo: LANDING_THEMES.kidsparty.fallbackPhoto },
};

export function sampleInvitationViewModel(styleId: InvitationStyleId): InvitationViewModel {
  const sample = WEDDING_SAMPLES[styleId];
  const theme = LANDING_THEMES[styleId];
  return {
    title: sample?.title ?? "YIDO",
    eventDate: "2027-09-18T18:00:00",
    description: theme?.categoryLabel ?? "Digital invitation",
    coverImageUrl: sample?.photo ?? theme?.fallbackPhoto ?? null,
    locale: "el",
    slug: "preview",
    styleId,
    isPreview: true,
    eyebrow: theme?.defaultEyebrow ?? "Invitation",
    dressCode: "Smart Casual",
    welcomeText: "Σας προσκαλούμε να γιορτάσουμε μαζί αυτή τη ξεχωριστή μέρα.",
    footerText: "Σας περιμένουμε με χαρά",
    rsvpDeadline: null,
    venues: [
      {
        id: "v1",
        name: "Κτήμα Ελαιών",
        venueType: "Reception",
        address: "Λεωφόρος Κηφισίας 12",
        city: "Αθήνα",
        googleMapsUrl: null,
        time: "18:00",
      },
    ],
    persons: [],
    gallery: sample?.photo
      ? [{ id: "g1", url: sample.photo, thumbnailUrl: sample.photo, altText: null }]
      : [],
    rsvp: { enabled: true, inviteToken: null, guestName: null, questions: [] },
    wishes: [],
    sections: {
      hero: on,
      welcome: { enabled: true, config: { heading: "Καλώς ήρθατε" } },
      countdown: on,
      details: { enabled: true, config: { heading: "Πότε & Πού" } },
      venue: on,
      rsvp: on,
      footer: on,
      video: off,
      coupleGallery: sample?.photo
        ? { enabled: true, config: { heading: "Φωτογραφίες", columns: 3 } }
        : off,
      weddingCast: off,
      wishes: off,
      quiz: off,
      vendors: off,
    },
  };
}
