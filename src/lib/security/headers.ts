/**
 * Security headers applied to every response (via next.config.ts `headers()`).
 *
 * The storefront is statically generated / ISR-cached for speed, SEO and the Cloudflare
 * free-tier CPU budget, so it cannot use per-request CSP nonces. It gets a CSP that is
 * strict on everything except inline scripts (Next.js inlines its hydration payload).
 * The storefront renders no user-supplied HTML, which keeps that trade-off low-risk.
 *
 * `/admin` is always dynamic and gets a stricter nonce-based CSP from `src/proxy.ts`,
 * which overrides the `Content-Security-Policy` header below for those routes.
 */

const isDev = process.env.NODE_ENV === "development";

/** Third-party origins the storefront may talk to. Keep this list short and explicit. */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const CLARITY = ["https://*.clarity.ms", "https://c.bing.com"];
const TURNSTILE = "https://challenges.cloudflare.com";

export const storefrontCsp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${CLARITY.join(" ")} ${TURNSTILE}${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' blob: data: ${SUPABASE_URL} ${CLARITY.join(" ")}`,
  "font-src 'self'",
  `connect-src 'self' ${SUPABASE_URL} ${CLARITY.join(" ")}`,
  `frame-src ${TURNSTILE}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
]
  .join("; ")
  .replace(/\s{2,}/g, " ");

/** Headers for every route (storefront + admin). */
export const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];
