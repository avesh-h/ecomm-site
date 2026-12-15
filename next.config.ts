import type { NextConfig } from "next";
import { securityHeaders, storefrontCsp } from "./src/lib/security/headers";

const nextConfig: NextConfig = {
  // Cache Components is NOT enabled: @opennextjs/cloudflare does not fully support it yet
  // (see docs/SPEC.md → D12). We use the stable model instead: static generation, ISR
  // (`revalidate`), `unstable_cache` with tags, and on-demand `revalidateTag`/`revalidatePath`.
  cacheComponents: false,
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: {
    // Admin image uploads (two pre-resized WebP files, usually < 500 KB) go through server actions.
    serverActions: { bodySizeLimit: "3mb" },
  },
  images: {
    // Pre-sized WebP files + custom loader instead of a paid optimization service.
    loader: "custom",
    loaderFile: "./src/lib/images/loader.ts",
    deviceSizes: [600, 900, 1200],
    imageSizes: [],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    // Admin → Home page moved under Admin → Content (D39); old bookmarks still work.
    return [{ source: "/admin/home/:path*", destination: "/admin/content/home/:path*", permanent: false }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Storefront CSP everywhere EXCEPT /admin, whose stricter nonce CSP comes from src/proxy.ts.
      {
        source: "/((?!admin(?:/|$)).*)",
        headers: [{ key: "Content-Security-Policy", value: storefrontCsp }],
      },
    ];
  },
};

export default nextConfig;

import("@opennextjs/cloudflare").then((m) => m.initOpenNextCloudflareForDev());
