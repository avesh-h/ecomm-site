import { z } from "zod";

/*
 * Source price + margin → our price (decision D37). Shared by the product form (live
 * calculation), the save action and the import script's rules, so they always agree.
 *
 *   our price = source price + margin %, rounded to the nearest ₹10
 *   e.g. ₹1,000 + 20 % = ₹1,200 · ₹1,234 + 20 % = ₹1,480.80 → ₹1,480
 *
 * "Margin" always means "added on top of the source price" (a markup), never "% of the
 * selling price". Our price itself is products.price_paise — the one the website shows.
 */

export const MARGIN_MIN = -100;
export const MARGIN_MAX = 10000;

/** Margin as typed: "20", "12.5", "20%" → 20 / 12.5. Empty → null. */
export const marginPercent = z
  .string()
  .trim()
  .transform((v) => v.replace(/[%\s]/g, ""))
  .refine((v) => v === "" || /^-?\d{1,5}(\.\d{1,2})?$/.test(v), "Enter a percentage like 20 or 12.5")
  .transform((v) => (v === "" ? null : Number(v)))
  .refine((v) => v === null || (v >= MARGIN_MIN && v <= MARGIN_MAX), `Keep the margin between ${MARGIN_MIN} and ${MARGIN_MAX} %`);

/**
 * Source price + margin → our price in paise, rounded to the nearest ₹10. Whole-number maths
 * (margin has at most 2 decimals), so it matches the database's category re-pricing (D42) exactly.
 */
export function priceFromMargin(sourcePaise: number, margin: number): number {
  const basisPoints = 10000 + Math.round(margin * 100);
  return Math.max(0, Math.round((sourcePaise * basisPoints) / 10_000_000) * 1000);
}

/** The margin a price really gives on a source price (2 decimals). Null if it can't be worked out. */
export function marginOf(sourcePaise: number, pricePaise: number): number | null {
  if (sourcePaise <= 0) return null;
  return Math.round(((pricePaise - sourcePaise) / sourcePaise) * 10000) / 100;
}

/**
 * What to store. The margin you typed is kept when the price is exactly what it gives; if the
 * price was changed by hand, the stored margin becomes the real one — so it's never wrong.
 */
export function resolvePricing(sourcePaise: number | null, margin: number | null, pricePaise: number | null) {
  if (sourcePaise === null) return { sourcePaise: null, margin: null };
  if (pricePaise === null) return { sourcePaise, margin };
  if (margin !== null && priceFromMargin(sourcePaise, margin) === pricePaise) return { sourcePaise, margin };
  return { sourcePaise, margin: marginOf(sourcePaise, pricePaise) };
}

/** 20 → "20", 12.5 → "12.5" (for inputs). */
export const toMarginText = (m: number | null) => (m === null ? "" : String(Number(m)));

/** 🔒 A category's own margin (D42). Only sent to roles that may see pricing. */
export type CategoryMargin = { id: string; parentId: string | null; name: string; margin: number | null };

/**
 * The margin a product in this category follows: the category's own, else its parent's, and so
 * on up. Null when no category up the chain has one (then the product keeps its price). D42.
 */
export function categoryMargin(categoryId: string | null, all: CategoryMargin[]): { margin: number; from: string } | null {
  const byId = new Map(all.map((c) => [c.id, c]));
  const seen = new Set<string>();
  for (let c = categoryId ? byId.get(categoryId) : undefined; c && !seen.has(c.id); c = c.parentId ? byId.get(c.parentId) : undefined) {
    seen.add(c.id);
    if (c.margin !== null) return { margin: c.margin, from: c.name };
  }
  return null;
}
