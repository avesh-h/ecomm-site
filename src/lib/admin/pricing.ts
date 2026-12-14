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

/** Source price + margin → our price in paise, rounded to the nearest ₹10. */
export function priceFromMargin(sourcePaise: number, margin: number): number {
  return Math.max(0, Math.round((sourcePaise * (1 + margin / 100)) / 1000) * 1000);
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
