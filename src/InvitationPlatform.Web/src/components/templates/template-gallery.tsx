"use client";

import "@/components/invitations/template-fonts";
import { InvitationRenderer } from "@/components/invitations/templates";
import { sampleInvitationViewModel } from "@/components/invitations/sample-preview-data";
import { isInvitationStyleId, type InvitationStyleId } from "@/components/invitations/types";
import { LANDING_THEMES } from "@/components/invitations/templates/landing-presets";

export interface GalleryTemplate {
  id: string;
  name: string;
  description: string;
  eventType: string;
  category: string;
  previewImageUrl?: string | null;
  isPremium: boolean;
  sectionCount: number;
}

const GROUP_ORDER = [
  "Wedding",
  "Baptism",
  "Engagement",
  "Party",
  "Corporate",
  "Custom",
] as const;

const GROUP_LABELS: Record<string, string> = {
  Wedding: "Γάμος",
  Baptism: "Βάπτιση",
  Engagement: "Αρραβώνας",
  Party: "Γενέθλια & Πάρτι",
  Corporate: "Εταιρικό & Συνέδριο",
  Custom: "Άλλες εκδηλώσεις",
};

const STYLE_TAGS: Partial<Record<InvitationStyleId, { en: string; accent: string }>> = {
  rustic: { en: "Rustic", accent: "#7A5C3A" },
  boho: { en: "Bohemian", accent: "#C4704F" },
  minimal: { en: "Minimalist", accent: "#1F1F1F" },
  vintage: { en: "Romantic", accent: "#8B6070" },
  elegant: { en: "Grand Elegant", accent: "#D4B896" },
  floral: { en: "Romantic Floral", accent: "#6B1A2A" },
  wreath: { en: "Greenery", accent: "#2D5A3D" },
  dusty: { en: "Watercolour", accent: "#4A6A8A" },
  greengold: { en: "Save the Date", accent: "#2A4A30" },
  geometric: { en: "Gold Polygon", accent: "#C9A840" },
  video: { en: "Cinematic", accent: "#D4B896" },
};

export function TemplateGallery({
  templates,
  preferredEventType,
  onSelect,
}: {
  templates: GalleryTemplate[];
  preferredEventType?: string | null;
  onSelect: (templateId: string) => void;
}) {
  const groups = GROUP_ORDER.map((type) => ({
    type,
    items: templates.filter((t) => t.eventType === type),
  })).filter((g) => g.items.length > 0);

  const ordered = preferredEventType
    ? [...groups].sort((a, b) => {
        if (a.type === preferredEventType) return -1;
        if (b.type === preferredEventType) return 1;
        return 0;
      })
    : groups;

  return (
    <div className="space-y-12">
      {ordered.map((group) => (
        <section key={group.type}>
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.35em] text-burgundy">
                {group.type}
              </p>
              <h2 className="mt-1 font-atelier text-2xl text-ink sm:text-3xl">
                {GROUP_LABELS[group.type] ?? group.type}
              </h2>
            </div>
            <span className="text-xs text-muted">{group.items.length} πρότυπα</span>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {group.items.map((t) => (
              <TemplateLandingCard key={t.id} template={t} onSelect={onSelect} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function TemplateLandingCard({
  template,
  onSelect,
}: {
  template: GalleryTemplate;
  onSelect: (templateId: string) => void;
}) {
  const styleId = isInvitationStyleId(template.category) ? template.category : null;
  const meta = styleId ? STYLE_TAGS[styleId] : undefined;
  const theme = styleId ? LANDING_THEMES[styleId] : undefined;
  const accent = meta?.accent ?? theme?.accent ?? "var(--color-gold)";

  return (
    <article className="group relative overflow-hidden rounded-sm border border-rule bg-ink text-left">
      <div className="relative h-[420px] overflow-hidden">
        {styleId ? (
          <div className="pointer-events-none absolute left-1/2 top-0 origin-top -translate-x-1/2 scale-[0.42]">
            <div className="w-[390px]">
              <InvitationRenderer data={sampleInvitationViewModel(styleId)} />
            </div>
          </div>
        ) : (
          <div className="flex h-full items-center justify-center bg-ink text-white/60">
            {template.name}
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-5">
        <p className="mb-1 text-[8px] tracking-[0.45em]" style={{ color: `${accent}CC` }}>
          {meta?.en ?? template.eventType}
        </p>
        <h3 className="font-atelier text-xl text-white">{template.name}</h3>
        <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-white/50">{template.description}</p>
        <div className="mt-3 flex items-center justify-between text-[10px] tracking-[0.3em] text-white/40">
          <span>{template.sectionCount} ενότητες</span>
          {template.isPremium ? <span style={{ color: accent }}>Premium</span> : <span>Επιλογή</span>}
        </div>
      </div>
      <div
        className="pointer-events-none absolute bottom-0 left-0 h-0.5 w-full origin-left scale-x-0 transition-transform duration-300 group-hover:scale-x-100"
        style={{ backgroundColor: accent }}
      />
      <button
        type="button"
        onClick={() => onSelect(template.id)}
        className="absolute inset-0 z-10 cursor-pointer"
        aria-label={`Επιλογή προτύπου ${template.name}`}
      />
    </article>
  );
}
