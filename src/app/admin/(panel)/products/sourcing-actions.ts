"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { rupees } from "@/lib/admin/money";
import { SOURCE_TYPES } from "@/lib/admin/sourcing-options";
import { requireStaff } from "@/lib/auth/staff";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { FormState } from "../../actions";

/*
 * 🔒 Sourcing actions (private supplier + cost data). Only roles with BOTH "sourcing.view"
 * and "catalog.manage" may write; the database (RLS) checks the same roles again.
 * Sourcing never appears on the website (no storefront view includes it).
 */

const optionalText = (max: number) =>
  z.string().trim().max(max, `Keep it under ${max} characters`).transform((v) => v || null);

/** "amazon.in/dp/X" → "https://amazon.in/dp/X". Only http(s) links are allowed. */
const link = z
  .string()
  .trim()
  .max(2000, "That link is too long")
  .transform((v) => (v && !/^[a-z][a-z0-9+.-]*:/i.test(v) ? `https://${v}` : v))
  .refine((v) => {
    if (!v) return true;
    try {
      const u = new URL(v);
      return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".");
    } catch {
      return false;
    }
  }, "Enter a web link like amazon.in/dp/… or https://…")
  .transform((v) => v || null);

/** Indian mobile "98123 45678" / "098123-45678" → "+919812345678"; international "+44…" kept. */
const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s\-()]/g, ""))
  .transform((v) => (/^0?[6-9]\d{9}$/.test(v) ? `+91${v.replace(/^0/, "")}` : /^91[6-9]\d{9}$/.test(v) ? `+${v}` : v))
  .refine((v) => v === "" || /^\+[1-9]\d{7,14}$/.test(v), "Enter a phone number like 98123 45678 or +91 98123 45678")
  .transform((v) => v || null);

const schema = z
  .object({
    id: z.uuid().optional(),
    productId: z.uuid(),
    sourceType: z.enum(SOURCE_TYPES),
    sourceName: optionalText(120),
    sourceUrl: link,
    contactPhone: phone,
    costPrice: rupees,
    notes: optionalText(2000),
  })
  .refine((v) => v.sourceName || v.sourceUrl, { message: "Add a shop / seller name or a link", path: ["sourceName"] });

async function guard() {
  await requireStaff("sourcing.view");
  await requireStaff("catalog.manage");
}

export async function saveSource(_prev: FormState, formData: FormData): Promise<FormState> {
  await guard();
  const text = (k: string) => (formData.get(k) as string | null) ?? "";
  const parsed = schema.safeParse({
    id: formData.get("id") || undefined,
    productId: text("productId"),
    sourceType: text("sourceType"),
    sourceName: text("sourceName"),
    sourceUrl: text("sourceUrl"),
    contactPhone: text("contactPhone"),
    costPrice: text("costPrice"),
    notes: text("notes"),
  });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]> };
  const v = parsed.data;

  const row = {
    source_type: v.sourceType,
    source_name: v.sourceName,
    source_url: v.sourceUrl,
    contact_phone: v.contactPhone,
    cost_price_paise: v.costPrice,
    notes: v.notes,
  };
  const supabase = await createSupabaseServerClient();
  const { error, data } = v.id
    ? await supabase.from("product_sourcing").update(row).eq("id", v.id).eq("product_id", v.productId).select("id").maybeSingle()
    : await supabase.from("product_sourcing").insert({ ...row, product_id: v.productId }).select("id").maybeSingle();
  if (error || !data) return { error: "Couldn't save the source. Please try again." };

  revalidatePath(`/admin/products/${v.productId}`);
  return { ok: true };
}

export async function deleteSource(formData: FormData) {
  await guard();
  const id = z.uuid().parse(formData.get("id"));
  const productId = z.uuid().parse(formData.get("productId"));
  const supabase = await createSupabaseServerClient();
  await supabase.from("product_sourcing").delete().eq("id", id).eq("product_id", productId);
  revalidatePath(`/admin/products/${productId}`);
}
