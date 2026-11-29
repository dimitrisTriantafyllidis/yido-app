const PREVIEW_STYLES: Record<
  string,
  { bg: string; ink: string; muted: string; accent: string; panel: string }
> = {
  rustic: {
    bg: "#4A2E22",
    ink: "#F5EDE0",
    muted: "#D4C4B0",
    accent: "#C4A574",
    panel: "#2C1A12",
  },
  boho: {
    bg: "#E8D5B7",
    ink: "#3D2B1F",
    muted: "#7A6450",
    accent: "#8B6B4A",
    panel: "#F4E8D4",
  },
  minimal: {
    bg: "#F4F1EC",
    ink: "#1C1516",
    muted: "#8A8078",
    accent: "#1C1516",
    panel: "#FFFFFF",
  },
  vintage: {
    bg: "#F3E6DC",
    ink: "#5C3A3A",
    muted: "#A07A78",
    accent: "#C9A3A0",
    panel: "#FFF8F3",
  },
  elegant: {
    bg: "#1C1516",
    ink: "#F5EFE4",
    muted: "#C39C5E",
    accent: "#C39C5E",
    panel: "#2A1C1E",
  },
  floral: {
    bg: "#4A1221",
    ink: "#FBF9F4",
    muted: "#E8C4C8",
    accent: "#C39C5E",
    panel: "#5C1B2E",
  },
  wreath: {
    bg: "#2E5A4C",
    ink: "#FAFAF7",
    muted: "#C9D8D0",
    accent: "#C4A574",
    panel: "#23463B",
  },
  dusty: {
    bg: "#D5DEE6",
    ink: "#2F3E4A",
    muted: "#6E7F8C",
    accent: "#8FA4B3",
    panel: "#EEF3F6",
  },
  greengold: {
    bg: "#1F3A2E",
    ink: "#F6EED8",
    muted: "#D4C4A0",
    accent: "#C4993D",
    panel: "#163026",
  },
  geometric: {
    bg: "#F7F0EA",
    ink: "#3A1112",
    muted: "#9C6B6E",
    accent: "#C4993D",
    panel: "#FFFFFF",
  },
  classic: {
    bg: "#2E5A4C",
    ink: "#FAFAF7",
    muted: "rgba(255,255,255,0.7)",
    accent: "#C4A574",
    panel: "#1A1A18",
  },
  romantic: {
    bg: "#7A3A48",
    ink: "#FBF4F2",
    muted: "#E8C4C8",
    accent: "#E8B4B8",
    panel: "#5C2A34",
  },
  birthday: {
    bg: "#3D2B5C",
    ink: "#FBF9F4",
    muted: "#D4C4E8",
    accent: "#C4993D",
    panel: "#2A1C42",
  },
  video: {
    bg: "#0C0C0A",
    ink: "#F0EDE8",
    muted: "#D4B896",
    accent: "#D4B896",
    panel: "#161614",
  },
  baptism: {
    bg: "#4A90D9",
    ink: "#F8FBFF",
    muted: "#D4EAFA",
    accent: "#C5A55A",
    panel: "#3A7AB8",
  },
  corporate: {
    bg: "#0B1220",
    ink: "#F4F7FB",
    muted: "#4A90E2",
    accent: "#4A90E2",
    panel: "#121A2C",
  },
  conference: {
    bg: "#0C0B14",
    ink: "#F6F3FF",
    muted: "#9B8AFF",
    accent: "#9B8AFF",
    panel: "#161428",
  },
  engagement: {
    bg: "#C46A7A",
    ink: "#FBF6F7",
    muted: "#F4E8EB",
    accent: "#C4A060",
    panel: "#A85565",
  },
  graduation: {
    bg: "#6D3CC9",
    ink: "#FAF8FF",
    muted: "#EFE8FA",
    accent: "#C4A060",
    panel: "#5A2FB0",
  },
  anniversary: {
    bg: "#2E5A4C",
    ink: "#FAFAF7",
    muted: "#C9D8D0",
    accent: "#A88B5A",
    panel: "#23463B",
  },
  babyshower: {
    bg: "#5C8A7A",
    ink: "#FAFAF7",
    muted: "#EEF3EF",
    accent: "#D9C9A8",
    panel: "#4A7566",
  },
  holiday: {
    bg: "#14201B",
    ink: "#FAFAF7",
    muted: "#B8473D",
    accent: "#D9C9A8",
    panel: "#1A2A23",
  },
  nameday: {
    bg: "#7A5A7A",
    ink: "#FAFAF7",
    muted: "#F3F1EC",
    accent: "#2E5A4C",
    panel: "#654A65",
  },
  kidsparty: {
    bg: "#E07A2E",
    ink: "#FFFDF7",
    muted: "#FFF3DE",
    accent: "#2E8A9A",
    panel: "#C96A22",
  },
};

const KNOWN_CATEGORIES = new Set(Object.keys(PREVIEW_STYLES));

export function templatePreviewCategory(category?: string | null) {
  const key = (category ?? "classic").toLowerCase();
  return KNOWN_CATEGORIES.has(key) ? key : "classic";
}

export function templatePreviewSrc(category?: string | null, remoteUrl?: string | null) {
  if (remoteUrl && remoteUrl.startsWith("/") && !remoteUrl.includes("unsplash")) {
    return remoteUrl;
  }
  return `/templates/${templatePreviewCategory(category)}.svg`;
}

export function TemplatePreviewImage({
  category,
  name,
  className = "",
}: {
  category?: string | null;
  name?: string | null;
  remoteUrl?: string | null;
  className?: string;
}) {
  const style = PREVIEW_STYLES[templatePreviewCategory(category)];
  const label = name?.trim() || "YIDO";

  return (
    <div className={`relative overflow-hidden ${className}`} style={{ backgroundColor: style.bg }}>
      <div
        className="pointer-events-none absolute inset-3 rounded-sm border"
        style={{ borderColor: `${style.accent}66` }}
      />
      <div className="relative z-10 flex h-full flex-col items-center justify-center gap-2 px-4 text-center">
        <span
          className="text-[9px] font-semibold uppercase tracking-[0.32em]"
          style={{ color: style.muted }}
        >
          YIDO
        </span>
        <span
          className="font-display text-lg leading-tight sm:text-xl"
          style={{ color: style.ink }}
        >
          {label}
        </span>
        <span className="h-px w-10" style={{ backgroundColor: style.accent }} />
        <span
          className="text-[10px] uppercase tracking-[0.18em]"
          style={{ color: style.muted }}
        >
          Invitation
        </span>
      </div>
    </div>
  );
}
