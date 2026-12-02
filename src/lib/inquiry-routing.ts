/**
 * Which WhatsApp number receives a product's inquiry (decision D28) — the most specific wins:
 *   1. the product's own number
 *   2. its main category's number, then that category's parent, grandparent…
 *   3. the site default (Admin → Settings)
 * Shared by the admin (to preview "inquiries go to …") and the website (to build the wa.me link).
 */
export interface RoutingCategory {
  id: string;
  parentId: string | null;
  name: string;
  inquiryWhatsapp: string | null;
}

export type InquiryRoute =
  | { number: string; source: "product" }
  | { number: string; source: "category"; categoryName: string }
  | { number: string; source: "default" }
  | { number: null; source: "none" };

export function routeInquiry(
  productNumber: string | null,
  primaryCategoryId: string | null,
  categories: RoutingCategory[],
  siteDefault: string | null,
): InquiryRoute {
  if (productNumber) return { number: productNumber, source: "product" };
  const byId = new Map(categories.map((c) => [c.id, c]));
  const seen = new Set<string>();
  let cur = primaryCategoryId ? byId.get(primaryCategoryId) : undefined;
  while (cur && !seen.has(cur.id)) {
    if (cur.inquiryWhatsapp) return { number: cur.inquiryWhatsapp, source: "category", categoryName: cur.name };
    seen.add(cur.id);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return siteDefault ? { number: siteDefault, source: "default" } : { number: null, source: "none" };
}

/** "from category Suits" / "site default" — for admin hints. */
export function routeLabel(r: InquiryRoute): string {
  if (r.source === "product") return "this product’s own number";
  if (r.source === "category") return `from category “${r.categoryName}”`;
  if (r.source === "default") return "the site default";
  return "no number set";
}
