import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { isIndexable, publicEnv } from "@/lib/env.public";
import "./globals.css";

// Placeholder typeface — the final serif + sans pairing is chosen in Phase 1 (design system).
const sans = Geist({ variable: "--font-sans", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_SITE_URL),
  title: { default: "Coming soon", template: "%s" },
  description: "A considered catalogue of things worth keeping.",
  // Everything is noindex until the real domain goes live (NEXT_PUBLIC_SITE_INDEXABLE=true).
  robots: isIndexable ? { index: true, follow: true } : { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f4ef" },
    { media: "(prefers-color-scheme: dark)", color: "#14130f" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${sans.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
