import type { InvitationSectionState, InvitationViewModel } from "@/components/invitations/types";
import { sampleInvitationViewModel } from "@/components/invitations/sample-preview-data";

export interface Demo {
  slug: string;
  label: string;
  title: string;
  summary: string;
  view: InvitationViewModel;
}

const on = (config: Record<string, unknown> = {}): InvitationSectionState => ({ enabled: true, config });

/** Keeps the demos in the future: rolls the date to the next year once it has passed. */
function upcoming(monthDayTime: string, firstYear: number): string {
  let year = firstYear;
  while (new Date(`${year}-${monthDayTime}`).getTime() < Date.now()) year += 1;
  return `${year}-${monthDayTime}`;
}

function mapSearch(place: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
}

function photos(...ids: string[]) {
  return ids.map((id, i) => {
    const url = `https://images.unsplash.com/${id}?w=900&h=1200&fit=crop&auto=format`;
    return { id: `g${i + 1}`, url, thumbnailUrl: url, altText: null };
  });
}

function wedding(): InvitationViewModel {
  const base = sampleInvitationViewModel("rustic");
  return {
    ...base,
    isPreview: false,
    isDemo: true,
    slug: "demo-gamos",
    title: "Μαρία & Γιώργος",
    eyebrow: "Σας προσκαλούμε στον γάμο μας",
    description: "Θα χαρούμε να γιορτάσετε μαζί μας.",
    eventDate: upcoming("09-18T18:00:00", 2027),
    dressCode: "Επίσημο ένδυμα",
    welcomeText:
      "Με μεγάλη χαρά σας προσκαλούμε να μοιραστείτε μαζί μας μια από τις πιο όμορφες μέρες της ζωής μας.",
    footerText: "Σας περιμένουμε με αγάπη",
    venues: [
      {
        id: "v1",
        name: "Κτήμα Ελαιών",
        venueType: "Reception",
        address: "Λεωφόρος Βάρης-Κορωπίου",
        city: "Βάρη",
        googleMapsUrl: mapSearch("Λεωφόρος Βάρης-Κορωπίου, Βάρη"),
        time: "18:00",
      },
    ],
    gallery: photos(
      "photo-1519741497674-611481863552",
      "photo-1522673607200-164d1b6ce486",
      "photo-1529636798458-92182e662485"
    ),
    wishes: [
      { id: "w1", name: "Ελένη", message: "Να ζήσετε ευτυχισμένοι! Ανυπομονούμε να γιορτάσουμε μαζί σας." },
      { id: "w2", name: "Νίκος και Άννα", message: "Κάθε ευτυχία στη νέα σας αρχή." },
    ],
    sections: { ...base.sections, wishes: on({ title: "Ευχές" }) },
  };
}

function baptism(): InvitationViewModel {
  const base = sampleInvitationViewModel("baptism");
  return {
    ...base,
    isPreview: false,
    isDemo: true,
    slug: "demo-vaptisi",
    title: "Ο μικρός Αντώνης",
    description: "Σας περιμένουμε στη βάπτιση του γιου μας.",
    eventDate: upcoming("05-16T12:00:00", 2027),
    dressCode: null,
    welcomeText: "Με χαρά σας προσκαλούμε στο μυστήριο της βάπτισης και στο γεύμα που θα ακολουθήσει.",
    footerText: "Οι γονείς, Κατερίνα και Πέτρος",
    venues: [
      {
        id: "v1",
        name: "Ιερός Ναός Αγίας Μαρίνας",
        venueType: "Church",
        address: "Παραλιακή Λεωφόρος",
        city: "Γλυφάδα",
        googleMapsUrl: mapSearch("Παραλιακή Λεωφόρος, Γλυφάδα"),
        time: "12:00",
      },
      {
        id: "v2",
        name: "Αίθουσα Θάλασσα",
        venueType: "Reception",
        address: "Λεωφόρος Ποσειδώνος",
        city: "Βούλα",
        googleMapsUrl: mapSearch("Λεωφόρος Ποσειδώνος, Βούλα"),
        time: "14:00",
      },
    ],
    sections: {
      ...base.sections,
      coupleGallery: { enabled: false, config: {} },
      details: on({
        heading: "Πότε και πού",
        schedule: [
          { time: "12:00", title: "Μυστήριο" },
          { time: "13:30", title: "Αναμνηστικές φωτογραφίες" },
          { time: "14:00", title: "Γεύμα" },
        ],
      }),
    },
  };
}

function birthday(): InvitationViewModel {
  const base = sampleInvitationViewModel("birthday");
  return {
    ...base,
    isPreview: false,
    isDemo: true,
    slug: "demo-genethlia",
    title: "Η Άννα γίνεται 30",
    eyebrow: "Πάρτι γενεθλίων",
    description: "Μουσική, φίλοι και μια μεγάλη τούρτα.",
    eventDate: upcoming("06-12T21:00:00", 2027),
    dressCode: "Ό,τι σας κάνει να χορεύετε",
    welcomeText: "Κλείνω τα 30 και θέλω να το γιορτάσουμε όλοι μαζί. Φέρτε μόνο την καλή σας διάθεση.",
    footerText: "Τα λέμε στην πίστα",
    venues: [
      {
        id: "v1",
        name: "Ταράτσα Λυκαβηττός",
        venueType: "Party",
        address: "Σαρανταπήχου 40",
        city: "Αθήνα",
        googleMapsUrl: mapSearch("Σαρανταπήχου 40, Αθήνα"),
        time: "21:00",
      },
    ],
    sections: {
      ...base.sections,
      coupleGallery: { enabled: false, config: {} },
      details: on({
        heading: "Το πρόγραμμα",
        schedule: [
          { time: "21:00", title: "Ποτό καλωσορίσματος" },
          { time: "22:30", title: "Τούρτα" },
          { time: "23:00", title: "Χορός" },
        ],
      }),
    },
  };
}

/** Built per request, so the dates always stay ahead. */
export function getDemos(): Demo[] {
  return [
    {
      slug: "gamos",
      label: "Γάμος",
      title: "Μαρία & Γιώργος",
      summary: "Τελετή και δεξίωση στο ίδιο κτήμα, φωτογραφίες, ευχές καλεσμένων και RSVP.",
      view: wedding(),
    },
    {
      slug: "vaptisi",
      label: "Βάπτιση",
      title: "Ο μικρός Αντώνης",
      summary: "Μυστήριο και γεύμα, πρόγραμμα της ημέρας και αντίστροφη μέτρηση.",
      view: baptism(),
    },
    {
      slug: "genethlia",
      label: "Γενέθλια",
      title: "Η Άννα γίνεται 30",
      summary: "Βραδινό πάρτι με πρόγραμμα, χάρτη και γρήγορη απάντηση.",
      view: birthday(),
    },
  ];
}

export function getDemo(slug: string): Demo | undefined {
  return getDemos().find((demo) => demo.slug === slug);
}
