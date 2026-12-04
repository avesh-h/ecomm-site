/**
 * Site-wide settings. The name is a WORKING NAME until the brand is chosen
 * (docs/SPEC.md → open items). Change it here and it updates everywhere.
 */
export const site = {
  name: "Saar",
  tagline: "A considered catalogue of things worth keeping.",
  description:
    "Fashion, home and everyday objects, chosen with care. Ask us anything on WhatsApp.",
  locale: "en_IN",
  /** From Google Search Console → "HTML tag" method: just the content="…" value. Public by design. */
  googleSiteVerification: "UXpF2KOkwc9KVEz3GJ_HUTACoWAeL0y7crah7f-ULPU",
  // The WhatsApp number lives in the database (Admin → Settings), not here.
} as const;
