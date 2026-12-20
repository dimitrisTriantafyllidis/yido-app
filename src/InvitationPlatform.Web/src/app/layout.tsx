import type { Metadata } from "next";
import { connection } from "next/server";
import { EB_Garamond, Inter, Literata } from "next/font/google";
import { AuthProvider } from "@/lib/auth-context";
import { CookieConsent } from "@/components/consent/cookie-consent";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "greek"],
});

const garamond = EB_Garamond({
  variable: "--font-garamond",
  subsets: ["latin", "greek"],
  style: ["normal", "italic"],
});

const literata = Literata({
  variable: "--font-literata",
  subsets: ["latin", "greek"],
});

export const metadata: Metadata = {
  title: "YIDO - Your Important Day Online",
  description: "Δημιουργήστε την ψηφιακή σας πρόσκληση για γάμο, βάπτιση και κάθε σημαντική εκδήλωση.",
};

// Every page renders per request so the CSP nonce from proxy.ts can be applied (backlog §2.9).
export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await connection();
  return (
    <html lang="el" className={`${inter.variable} ${literata.variable} ${garamond.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <AuthProvider>{children}</AuthProvider>
        <CookieConsent />
      </body>
    </html>
  );
}
