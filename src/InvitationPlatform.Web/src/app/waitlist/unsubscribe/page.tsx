import type { Metadata } from "next";
import { Suspense } from "react";
import { WaitlistTokenAction } from "@/components/landing/waitlist-token-action";

export const metadata: Metadata = { title: "Λίστα αναμονής | YIDO", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense>
      <WaitlistTokenAction action="unsubscribe" />
    </Suspense>
  );
}
