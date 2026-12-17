import { site } from "@/lib/site";

/*
 * The ADMIN app's manifest (D41): a second installable app, separate from the shop app (D36).
 * Its own id + scope (/admin), so the phone keeps two icons: "Saar" (shop) and "Saar Admin".
 * Linked only from the admin pages (src/app/admin/layout.tsx). It lives outside /admin so the
 * browser can fetch it without a sign-in (it holds nothing private: names, colours, icons).
 * No offline copy: the service worker never touches /admin, so no private data is kept on the phone.
 */
export const dynamic = "force-static";

export function GET() {
  const manifest = {
    name: `${site.name} Admin`,
    short_name: `${site.name} Admin`,
    description: `Manage ${site.name}: orders, inquiries, products and content.`,
    // id never changes, or phones treat it as a different app.
    id: "/admin",
    start_url: "/admin",
    scope: "/admin",
    display: "standalone",
    lang: "en-IN",
    dir: "ltr",
    categories: ["business", "productivity"],
    prefer_related_applications: false,
    background_color: "#f5f2eb",
    theme_color: "#1c1b17",
    icons: [
      { src: "/icons/admin-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/admin-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/admin-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Long-press the app icon (Android): quick ways in.
    shortcuts: [
      { name: "Orders & inquiries", url: "/admin/inquiries", icons: [{ src: "/icons/admin-192.png", sizes: "192x192", type: "image/png" }] },
      { name: "Products", url: "/admin/products", icons: [{ src: "/icons/admin-192.png", sizes: "192x192", type: "image/png" }] },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" },
  });
}
