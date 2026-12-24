import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { DemoBar } from "@/components/demo/demo-bar";
import { getDemo } from "@/components/demo/demo-data";
import { InvitationRenderer } from "@/components/invitations/templates";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const demo = getDemo((await params).slug);
  if (!demo) return { title: "Demo | YIDO" };
  return { title: `${demo.label}: δείγμα πρόσκλησης | YIDO`, description: demo.summary };
}

export default async function DemoInvitationPage({ params }: Props) {
  const { slug } = await params;
  // The first demo lived here; old links keep working.
  if (slug === "invitation") redirect("/demo/gamos");
  const demo = getDemo(slug);
  if (!demo) notFound();

  return (
    <>
      <DemoBar text="Demo πρόσκλησης με φανταστικά στοιχεία." />
      <main>
        <InvitationRenderer data={demo.view} />
      </main>
    </>
  );
}
