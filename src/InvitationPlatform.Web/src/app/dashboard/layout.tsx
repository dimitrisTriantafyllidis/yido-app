"use client";

import { RequireAuth } from "@/lib/require-auth";
import { PortalShell } from "@/components/dashboard/portal-shell";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RequireAuth>
      <PortalShell>{children}</PortalShell>
    </RequireAuth>
  );
}
