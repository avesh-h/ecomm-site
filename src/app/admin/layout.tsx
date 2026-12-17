import type { Metadata } from "next";
import { headers } from "next/headers";
import { ThemeScript } from "@/components/theme-script";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
  // The separate "Saar Admin" app (D41) instead of the shop app: own manifest, name and icon.
  manifest: "/admin.webmanifest",
  applicationName: `${site.name} Admin`,
  appleWebApp: { capable: true, title: `${site.name} Admin`, statusBarStyle: "default" },
  icons: { apple: "/icons/admin-apple-180.png" },
};

/**
 * Admin pages use a strict nonce-based CSP (src/proxy.ts); the theme script gets the nonce.
 */
export default async function AdminRootLayout({ children }: LayoutProps<"/admin">) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <>
      <ThemeScript nonce={nonce} />
      {children}
    </>
  );
}
