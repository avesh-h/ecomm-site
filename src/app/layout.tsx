import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Hanken_Grotesk } from "next/font/google";
import { isIndexable, publicEnv } from "@/lib/env.public";
import { site } from "@/lib/site";
import "./globals.css";

// Fonts are downloaded at build time and self-hosted — no request to Google from visitors.
// Mobile-first font budget: only what the first screen needs is preloaded.
//  - display: Cormorant Garamond, one variable file for every weight (preloaded)
//  - display italic: used for a single word on the home page → small, NOT preloaded
//  - body: Hanken Grotesk regular only (the storefront uses no other body weight)
const display = Cormorant_Garamond({
  variable: "--font-display",
  subsets: ["latin"],
  display: "swap",
});
const displayItalic = Cormorant_Garamond({
  variable: "--font-display-italic",
  subsets: ["latin"],
  weight: "300",
  style: "italic",
  display: "swap",
  preload: false,
});
const body = Hanken_Grotesk({
  variable: "--font-body",
  subsets: ["latin"],
  weight: "400",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_SITE_URL),
  title: { default: `${site.name} — ${site.tagline}`, template: `%s · ${site.name}` },
  description: site.description,
  applicationName: site.name,
  // iPhone "Add to Home Screen": opens full-screen with this name (the icon is src/app/apple-icon.png).
  appleWebApp: { capable: true, title: site.name, statusBarStyle: "default" },
  // Pages with a photo (products, categories) replace this image with their own.
  openGraph: { siteName: site.name, locale: site.locale, type: "website", images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: site.name }] },
  // Google Search Console ownership check (the code is public by design). Empty = no tag.
  verification: site.googleSiteVerification ? { google: site.googleSiteVerification } : undefined,
  // Everything is noindex until the real domain goes live (NEXT_PUBLIC_SITE_INDEXABLE=true).
  robots: isIndexable ? { index: true, follow: true } : { index: false, follow: false },
};

export const viewport: Viewport = {
  // Use the full screen on notched phones; the layout adds safe-area padding where needed.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f2eb" },
    { media: "(prefers-color-scheme: dark)", color: "#151410" },
  ],
};

// The theme script (src/components/theme-script.tsx) lives in the storefront and admin layouts (different CSP rules).
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" data-scroll-behavior="smooth" className={`${display.variable} ${displayItalic.variable} ${body.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
