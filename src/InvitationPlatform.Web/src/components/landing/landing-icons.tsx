import Image from "next/image";

export function FeatureIcon({ src }: { src: string }) {
  return (
    <div className="flex size-12 shrink-0 items-center justify-center rounded-xs border border-rule bg-band">
      <Image src={src} alt="" width={24} height={24} unoptimized className="size-6" />
    </div>
  );
}

export function CheckIcon({ variant = "gold" }: { variant?: "gold" | "burgundy" }) {
  const src = variant === "burgundy" ? "/landing/check-burgundy.svg" : "/landing/check.svg";
  return (
    <span className="inline-flex size-4 shrink-0 overflow-clip">
      <Image src={src} alt="" width={16} height={16} unoptimized className="size-4" />
    </span>
  );
}

export function SocialIcon({ src, label, href }: { src: string; label: string; href: string }) {
  return (
    <a
      href={href}
      aria-label={label}
      className="flex size-11 items-center justify-center rounded-xs border border-rule bg-card transition-colors hover:bg-band"
    >
      <Image src={src} alt="" width={16} height={16} unoptimized className="size-4" />
    </a>
  );
}
