import Link from "next/link";

/** Sits above every demo so it can never be mistaken for a real invitation or account. */
export function DemoBar({ text }: { text: string }) {
  return (
    <div className="on-dark bg-burgundy-deep text-on-dark">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-6 px-5 py-1 text-sm">
        <p className="py-2">{text}</p>
        <nav aria-label="Demo" className="flex gap-6">
          <Link href="/demo" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-white">
            Όλα τα demo
          </Link>
          <Link href="/register" className="inline-flex min-h-11 items-center font-semibold text-white underline underline-offset-4">
            Δημιουργία δικής σας
          </Link>
        </nav>
      </div>
    </div>
  );
}
