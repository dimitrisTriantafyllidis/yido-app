import Link from "next/link";

export function LandingLogo({
  href = "/",
  color = "var(--color-burgundy)",
  size = "default",
}: {
  href?: string;
  color?: string;
  size?: "default" | "lg";
}) {
  const textSize = size === "lg" ? "text-[36px]" : "text-[28px] md:text-[32px]";
  return (
    <Link href={href} className="flex items-center gap-1.5">
      <span className={`font-atelier font-medium leading-none tracking-wide ${textSize}`} style={{ color }}>
        YIDO
      </span>
      <span className="size-1.5 bg-gold" aria-hidden />
    </Link>
  );
}
