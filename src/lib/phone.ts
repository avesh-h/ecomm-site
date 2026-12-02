import { z } from "zod";

/*
 * Phone numbers (shared by admin forms, the inquiry sheet and the server).
 * Stored in international format (E.164): "+919812345678".
 */

/** "98123 45678" / "098123-45678" / "91 98123 45678" → "+919812345678"; "+44…" kept. "" → "". */
export function normalizePhone(input: string): string {
  const v = input.trim().replace(/[\s\-().]/g, "");
  if (/^0?[6-9]\d{9}$/.test(v)) return `+91${v.replace(/^0/, "")}`; // Indian mobile
  if (/^91[6-9]\d{9}$/.test(v)) return `+${v}`;
  return v;
}

export const E164_RE = /^\+[1-9]\d{7,14}$/;

/** Optional phone field: empty → null; otherwise must be a valid number. */
export const optionalPhone = z
  .string()
  .transform(normalizePhone)
  .refine((v) => v === "" || E164_RE.test(v), "Enter a phone number like 98123 45678 or +91 98123 45678")
  .transform((v) => v || null);

/** "+919812345678" → "+91 98123 45678" (other countries shown as stored). */
export const prettyPhone = (p: string) => (/^\+91\d{10}$/.test(p) ? `+91 ${p.slice(3, 8)} ${p.slice(8)}` : p);

/** wa.me wants digits only: "+919812345678" → "919812345678". */
export const waDigits = (p: string) => p.replace(/\D/g, "");
