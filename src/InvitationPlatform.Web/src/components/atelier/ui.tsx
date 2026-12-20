import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

/*
 * Shared Atelier pieces (stationery craft: paper, burgundy ink, gold as fine detail).
 * Server-safe: no hooks, so pages and client components can both use them.
 */

export type ButtonVariant = "primary" | "outline" | "text";

const BUTTON_BASE =
  "inline-flex min-h-11 items-center justify-center gap-2 text-[15px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "rounded-xs bg-burgundy px-5 py-2.5 text-white hover:bg-burgundy-deep",
  outline: "rounded-xs border border-burgundy bg-card px-5 py-2.5 text-burgundy hover:bg-band",
  text: "px-1 text-burgundy underline decoration-gold decoration-1 underline-offset-4 hover:text-burgundy-deep hover:decoration-burgundy",
};

/** Class names for a button look, for elements that cannot be the Button component. */
export function buttonClass(variant: ButtonVariant = "primary", extra = "") {
  return `${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${extra}`.trim();
}

type ButtonProps =
  | ({ variant?: ButtonVariant; href?: undefined } & ComponentProps<"button">)
  | ({ variant?: ButtonVariant; href: string } & Omit<ComponentProps<typeof Link>, "href">);

/** A real <button>, or a link when given href. Primary is burgundy with white text. */
export function Button({ variant = "primary", className = "", ...props }: ButtonProps) {
  const cls = buttonClass(variant, className);
  if ("href" in props && props.href !== undefined) return <Link {...props} className={cls} />;
  const { type = "button", ...rest } = props as ComponentProps<"button">;
  return <button type={type} {...rest} className={cls} />;
}

export type Tone = "neutral" | "ok" | "warn" | "danger" | "info" | "accent";

const TONES: Record<Tone, string> = {
  neutral: "bg-band text-muted",
  ok: "bg-ok-bg text-ok",
  warn: "bg-warn-bg text-warn",
  danger: "bg-danger-bg text-danger",
  info: "bg-info-bg text-info",
  accent: "bg-burgundy text-white",
};

/** A status always says it in words; the tone only supports the text. */
export function StatusPill({ tone = "neutral", children, className = "" }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-xs px-2 py-0.5 text-xs font-semibold ${TONES[tone]} ${className}`}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

/** A thin bar with a spoken label, e.g. "84 από 100 άτομα". */
export function ProgressBar({ value, max, label, className = "" }: { value: number; max: number; label: string; className?: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className={`h-2 w-full bg-band ${className}`}
    >
      <div className={`h-full ${pct >= 90 ? "bg-seal" : "bg-burgundy"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Page title in Garamond, with an optional line under it and actions on the right. */
export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  className = "",
}: {
  title: ReactNode;
  description?: ReactNode;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`flex flex-wrap items-end justify-between gap-4 ${className}`}>
      <div className="min-w-0">
        {eyebrow ? <p className="font-atelier text-lg italic text-burgundy">{eyebrow}</p> : null}
        <h1 className="font-atelier text-4xl leading-tight text-burgundy-deep sm:text-[44px]">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
    </header>
  );
}

/**
 * A ledger row: label in the left gutter, content on the right, a hairline rule on top
 * (the landing page's section pattern, sized for app screens).
 */
export function LedgerSection({
  id,
  label,
  children,
  className = "",
}: {
  id: string;
  label: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={`${id}-label`} className={`grid gap-3 border-t border-rule py-7 md:grid-cols-[200px_1fr] md:gap-10 ${className}`}>
      <h2 id={`${id}-label`} className="font-atelier text-[22px] leading-snug text-burgundy-deep">
        {label}
      </h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** A hairline-bordered surface. No rounded corners and no shadow. */
export function Panel({ children, className = "", as: Tag = "div" }: { children: ReactNode; className?: string; as?: "div" | "section" | "article" }) {
  return <Tag className={`border border-rule bg-card ${className}`}>{children}</Tag>;
}

// ------------------------------------------------------------------ forms

export const inputClass =
  "min-h-11 w-full rounded-sm border border-rule bg-card px-3.5 py-2.5 text-[15px] text-ink placeholder:text-muted/80 focus:border-burgundy focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-burgundy disabled:opacity-60";

export const labelClass = "mb-1.5 block text-sm font-medium text-ink";

export const checkboxClass = "mt-0.5 size-[18px] shrink-0 accent-burgundy";

/** Label, control and an optional hint or error, connected for screen readers. */
export function Field({
  id,
  label,
  hint,
  error,
  children,
  className = "",
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Input(props: ComponentProps<"input">) {
  return <input {...props} className={`${inputClass} ${props.className ?? ""}`} />;
}

export function Select(props: ComponentProps<"select">) {
  return <select {...props} className={`${inputClass} ${props.className ?? ""}`} />;
}

export function Textarea(props: ComponentProps<"textarea">) {
  return <textarea {...props} className={`${inputClass} ${props.className ?? ""}`} />;
}

/** Messages in a form or page. Errors are announced. */
export function Notice({ tone = "neutral", children, className = "" }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <p role={tone === "danger" ? "alert" : "status"} className={`px-4 py-3 text-sm ${TONES[tone]} ${className}`}>
      {children}
    </p>
  );
}

/** Wax-seal monogram, as on the landing envelope. Decorative. */
export function WaxSeal({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={`font-atelier flex size-11 shrink-0 items-center justify-center rounded-full bg-seal text-[15px] text-gold-on-dark ring-[3px] ring-burgundy ring-inset ${className}`}
    >
      {text}
    </span>
  );
}

/** Spinner for loading states, with a spoken label. */
export function Loading({ label = "Φόρτωση…", className = "" }: { label?: string; className?: string }) {
  return (
    <div role="status" className={`flex items-center justify-center py-20 ${className}`}>
      <span aria-hidden className="size-7 animate-spin rounded-full border-2 border-gold border-t-transparent motion-reduce:animate-none" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
