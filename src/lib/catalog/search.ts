import type { Category, Product } from "./types";

/*
 * Simple, free catalogue search (runs on the server over the public catalogue).
 * Every word typed must appear somewhere: name, brand, descriptions, categories or details.
 * Ranking: name matches first, then brand/category, then the rest. Fine for a catalogue of
 * hundreds of products; a database full-text search can replace it later if needed.
 */
const norm = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function searchProducts(query: string, products: Product[], categories: Category[]): Product[] {
  const words = norm(query).split(/[^a-z0-9₹]+/).filter((w) => w.length > 0).slice(0, 8);
  if (!words.length) return [];
  const catName = new Map(categories.map((c) => [c.id, c.name]));

  const scored = products.flatMap((p) => {
    const name = norm(p.name);
    const strong = norm([p.brand, ...p.categoryIds.map((id) => catName.get(id))].filter(Boolean).join(" "));
    const rest = norm([p.shortDescription, p.description, ...p.attributes.map((a) => `${a.name} ${a.value}`),
      ...p.variants.flatMap((v) => Object.values(v.options))].filter(Boolean).join(" "));
    let score = 0;
    for (const w of words) {
      if (name.includes(w)) score += name.split(/\s+/).some((t) => t.startsWith(w)) ? 6 : 4;
      else if (strong.includes(w)) score += 3;
      else if (rest.includes(w)) score += 1;
      else return []; // every word must match
    }
    return [{ p, score }];
  });
  return scored.toSorted((a, b) => b.score - a.score).map((x) => x.p);
}
