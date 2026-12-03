import type { Role } from "@/lib/auth/roles";

/** Roles the owner can give to staff (there is only ever one owner). */
export const ASSIGNABLE_ROLES = ["admin", "catalog_manager", "sales_agent", "viewer"] as const satisfies readonly Role[];
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

/** Plain-language summary of each role (matches src/lib/auth/roles.ts). */
export const ROLE_SUMMARY: Record<Role, string> = {
  owner: "Everything, including staff.",
  admin: "Everything except staff: products, categories, inquiries, settings.",
  catalog_manager: "Products and categories (incl. private supplier details). No inquiries.",
  sales_agent: "Inquiries: customers' numbers, statuses and notes. Can't edit products.",
  viewer: "Can look at the dashboard. Can't change anything.",
};

/** Readable temporary password, e.g. "kite-Rm4q-7wzp" (no look-alike characters). */
export function temporaryPassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  while (s.length < 12) {
    for (const b of crypto.getRandomValues(new Uint8Array(16))) {
      if (b < 220 && s.length < 12) s += chars[b % chars.length]; // 220 = 4 × 55: no bias
    }
  }
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}
