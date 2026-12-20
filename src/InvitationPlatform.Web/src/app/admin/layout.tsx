"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { AdminShell, AdminTopBar } from "@/components/admin/admin-sidebar";
import { AdminMfaGate } from "@/components/admin/admin-mfa-gate";
import { ImpersonationBanner } from "@/components/dashboard/impersonation-banner";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const isDashboard = pathname === "/admin";

  useEffect(() => {
    if (!loading && (!user || !user.isSystemAdmin)) {
      router.replace("/dashboard");
    }
  }, [loading, user, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper">
        <div className="size-8 animate-spin rounded-full border-2 border-gold border-t-transparent" />
      </div>
    );
  }

  if (!user?.isSystemAdmin) return null;

  // Admin rights need a session that passed 2FA (backlog §2.9).
  if (user.adminMfaRequired) return <AdminMfaGate user={user} onLogout={logout} />;

  // While "editing as" a customer the admin has no admin rights: say so instead of failing pages.
  if (user.impersonation)
    return (
      <div className="min-h-screen bg-paper">
        <ImpersonationBanner />
        <p className="mx-auto max-w-md px-4 py-16 text-center text-sm text-muted">
          Είστε συνδεδεμένοι ως πελάτης. Τερματίστε τη σύνδεση για να επιστρέψετε στη διαχείριση.
        </p>
      </div>
    );

  return (
    <AdminShell topBar={isDashboard ? <AdminTopBar onLogout={logout} /> : undefined}>
      {isDashboard ? (
        children
      ) : (
        <main className="px-4 pb-12 sm:px-6 md:px-10">
          <div className="mb-8 flex justify-end border-b border-rule py-4">
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <Link href="/dashboard" className="font-medium text-burgundy hover:underline">
                Portal Πελατών
              </Link>
              <span className="size-1 rounded-full bg-rule" aria-hidden />
              <button
                type="button"
                onClick={logout}
                className="font-medium text-muted hover:text-ink"
              >
                Αποσύνδεση
              </button>
            </div>
          </div>
          {children}
        </main>
      )}
    </AdminShell>
  );
}
