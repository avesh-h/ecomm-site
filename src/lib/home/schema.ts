import { z } from "zod";

/*
 * Home page sections (decision D35) — what each section type contains.
 * Shared by the admin (forms + saving) and the website (reading). The database stores the
 * `content` as JSON; it is ALWAYS parsed with these schemas before use, so a bad row can't
 * break the page (it's skipped instead).
 */

export const SECTION_TYPES = ["hero", "categories", "products", "spotlight", "quote"] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

export const SECTION_LABEL: Record<SectionType, string> = {
  hero: "Hero",
  categories: "Categories",
  products: "Products",
  spotlight: "Spotlight",
  quote: "Quote",
};

export const SECTION_HINT: Record<SectionType, string> = {
  hero: "The first block: headline, text, two buttons and two photos.",
  categories: "“Browse by category” tiles.",
  products: "A row of products, like “Currently loved” or “Winter special”.",
  spotlight: "A feature block with two photos, a heading, text and a button.",
  quote: "A short quote with a small caption.",
};

/** Types you can add more of (there is only ever one hero). */
export const ADDABLE_TYPES = ["products", "spotlight", "quote", "categories"] as const satisfies readonly SectionType[];

export const MAX_SECTIONS = 30;
export const MAX_PICKED = 24;

const text = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`);

/** A link: a page on this site ("/c/fashion") or a full https:// address. Empty = no button. */
export const linkHref = z.string().trim().max(500, "Keep the link under 500 characters").refine(
  (v) => v === "" || /^\/(?!\/)[^\s<>"'\\]*$/.test(v) || /^https:\/\/[^\s<>"'\\]+$/.test(v),
  "Use a page on this site (starting with /, e.g. /c/fashion) or a full https:// address",
);

const button = z.object({ label: text(40), href: linkHref }).default({ label: "", href: "" });

/** A photo slot: an uploaded photo, a product's first photo, or empty. */
export const photoSlot = z.union([
  z.object({ kind: z.literal("upload"), path: z.string().regex(/^home\/[0-9a-f-]{36}$/), tone: z.string().regex(/^#[0-9a-f]{6}$/).nullable().default(null) }),
  z.object({ kind: z.literal("product"), productId: z.uuid() }),
  z.null(),
]);
export type PhotoSlot = z.infer<typeof photoSlot>;
const photos = z.tuple([photoSlot, photoSlot]).default([null, null]);

export const heroContent = z.object({
  eyebrow: text(60).default(""),
  line1: text(60).min(1, "Write the headline"),
  line2: text(60).default(""),
  text: text(400).default(""),
  primary: button,
  secondary: button,
  photos,
});

export const categoriesContent = z.object({
  heading: text(80).default(""),
  mode: z.enum(["all", "picked"]).default("all"),
});

export const PRODUCT_SOURCES = ["picked", "featured", "newest", "category"] as const;
export type ProductSource = (typeof PRODUCT_SOURCES)[number];
export const PRODUCT_SOURCE_LABEL: Record<ProductSource, string> = {
  picked: "Hand-picked",
  featured: "Featured products",
  newest: "Newest products",
  category: "From a category",
};

export const productsContent = z.object({
  heading: text(80).min(1, "Write a heading"),
  text: text(200).default(""),
  source: z.enum(PRODUCT_SOURCES).default("picked"),
  categoryId: z.uuid().nullable().default(null),
  limit: z.number().int().min(1).max(MAX_PICKED).default(8),
});

export const spotlightContent = z.object({
  eyebrow: text(60).default(""),
  heading: text(80).min(1, "Write a heading"),
  text: text(400).default(""),
  button,
  photos,
});

export const quoteContent = z.object({
  quote: text(300).min(1, "Write the quote"),
  caption: text(60).default(""),
});

export const CONTENT_SCHEMA = {
  hero: heroContent,
  categories: categoriesContent,
  products: productsContent,
  spotlight: spotlightContent,
  quote: quoteContent,
} as const;

export type HeroContent = z.infer<typeof heroContent>;
export type CategoriesContent = z.infer<typeof categoriesContent>;
export type ProductsContent = z.infer<typeof productsContent>;
export type SpotlightContent = z.infer<typeof spotlightContent>;
export type QuoteContent = z.infer<typeof quoteContent>;

export type SectionContent =
  | { type: "hero"; content: HeroContent }
  | { type: "categories"; content: CategoriesContent }
  | { type: "products"; content: ProductsContent }
  | { type: "spotlight"; content: SpotlightContent }
  | { type: "quote"; content: QuoteContent };

/** Parses a database row's content for its type. Returns null if it doesn't fit (row is skipped). */
export function parseContent(type: string, content: unknown): SectionContent | null {
  if (!(SECTION_TYPES as readonly string[]).includes(type)) return null;
  const r = CONTENT_SCHEMA[type as SectionType].safeParse(content);
  return r.success ? ({ type, content: r.data } as SectionContent) : null;
}

/** Short title for the admin list, e.g. "Currently loved". */
export function sectionTitle(s: SectionContent): string {
  switch (s.type) {
    case "hero": return [s.content.line1, s.content.line2].filter(Boolean).join(" ");
    case "categories": return s.content.heading || "Categories";
    case "products": return s.content.heading;
    case "spotlight": return s.content.heading;
    case "quote": return s.content.quote;
  }
}
