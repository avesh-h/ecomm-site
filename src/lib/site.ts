/**
 * Site-wide settings. The name is a WORKING NAME until the brand is chosen
 * (docs/SPEC.md → open items). Change it here and it updates everywhere.
 */
export const site: {
  name: string; tagline: string; description: string; locale: string; whatsapp: string | null;
} = {
  name: "Saar",
  tagline: "A considered catalogue of things worth keeping.",
  description:
    "Fashion, home and everyday objects, chosen with care. Ask us anything on WhatsApp.",
  locale: "en_IN",
  /**
   * Business WhatsApp number in international format without "+", e.g. "919812345678".
   * null = not set yet (the header's WhatsApp shortcut stays hidden). Set in Phase 3.
   */
  whatsapp: null as string | null,
};
