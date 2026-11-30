import type { MetadataRoute } from "next";
import { isIndexable, publicEnv } from "@/lib/env.public";

export default function robots(): MetadataRoute.Robots {
  if (!isIndexable) {
    // Temporary URLs (*.workers.dev, previews) must never be indexed.
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api"] }],
    sitemap: `${publicEnv.NEXT_PUBLIC_SITE_URL}/sitemap.xml`,
  };
}
