import { z } from "zod";

/** A rupee amount as typed in the admin: "1,499.50" or "₹1499" → 149950 paise. Empty → null. */
export const rupees = z
  .string()
  .trim()
  .transform((v) => v.replace(/[,\s₹]/g, ""))
  .refine((v) => v === "" || /^\d{1,9}(\.\d{1,2})?$/.test(v), "Enter an amount like 1499 or 1499.50")
  .transform((v) => (v === "" ? null : Math.round(Number(v) * 100)));

/** Paise → the rupee text shown in admin inputs: 149900 → "1499", 149950 → "1499.50". */
export const toRupeesText = (paise: number | null) =>
  paise === null ? "" : paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
