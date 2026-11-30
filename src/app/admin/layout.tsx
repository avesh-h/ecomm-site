import type { Metadata } from "next";
import { headers } from "next/headers";
import { ThemeScript } from "@/components/theme-script";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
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
