import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

/**
 * The PWA manifest (D36): what "Install app" / "Add to Home Screen" shows and how the app opens.
 * The offline part lives in public/sw.js. iPhone reads the apple-* tags from the root layout instead.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: site.name,
    short_name: site.name,
    description: site.description,
    // id never changes, or phones treat it as a different app.
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    lang: "en-IN",
    dir: "ltr",
    categories: ["shopping", "lifestyle"],
    prefer_related_applications: false,
    background_color: "#f5f2eb",
    theme_color: "#0e3a2d",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Long-press the app icon (Android): quick ways in.
    shortcuts: [
      { name: "Search", url: "/search", icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
    ],
  };
}
