import "server-only";
import { createHmac } from "node:crypto";
import { orderedAxes } from "@/lib/catalog/variant-axes";
import { serverEnv } from "@/lib/env.server";
import { publicEnv } from "@/lib/env.public";
import { routeInquiry } from "@/lib/inquiry-routing";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabasePublicClient } from "@/lib/supabase/public";

/*
 * Saving an inquiry from the public product page (Phase 3, decision D28).
 *
 * ⚠️ The ONE place the public website writes to the database. It uses the secret-key client
 * (the public has no insert rights on these tables), so it must stay narrow:
 *   - the product/variant are re-read from the PUBLIC storefront views (must be live),
 *   - only these fields are written, and nothing is returned except the reference + WhatsApp link,
 *   - spam limits are checked first (per visitor network address and per phone number).
 */

// The database enforces the same limits again, under a lock (migration 20261203120000).
export const LIMITS = {
  perClient: { max: 5, minutes: 10 }, // same network address
  perPhone: { max: 3, minutes: 60 }, // same mobile number
};

/** Salted one-way hash of the visitor's network address — used only to count recent inquiries. */
export function clientHash(ip: string): string {
  return createHmac("sha256", serverEnv().SUPABASE_SECRET_KEY).update(`inquiry:${ip}`).digest("hex");
}

export interface InquiryInput {
  productId: string;
  variantId: string | null;
  intent: "order" | "inquiry"; // which button they pressed (D34)
  quantity: number | null; // orders only, 1–99
  channel: "whatsapp" | "callback";
  phone: string | null; // E.164, already validated
  name: string | null;
  message: string | null;
  sourcePath: string | null;
  ip: string;
}

export type InquiryResult =
  | { ok: true; ref: string; waUrl: string | null; phone: string | null }
  | { ok: false; reason: "not_found" | "sold_out" | "rate_limited" | "busy" | "no_number" | "failed" };

export async function createInquiry(input: InquiryInput): Promise<InquiryResult> {
  const pub = createSupabasePublicClient();
  const admin = createSupabaseAdminClient();
  const hash = clientHash(input.ip);

  // 1. Spam limits (count recent inquiries — nothing else is read).
  const since = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
  const [byClient, byPhone] = await Promise.all([
    admin.from("inquiries").select("id", { count: "exact", head: true })
      .eq("client_hash", hash).gte("created_at", since(LIMITS.perClient.minutes)),
    input.phone
      ? admin.from("inquiries").select("id", { count: "exact", head: true })
          .eq("phone_e164", input.phone).gte("created_at", since(LIMITS.perPhone.minutes))
      : Promise.resolve({ count: 0, error: null }),
  ]);
  if (byClient.error || byPhone.error) return { ok: false, reason: "failed" };
  if ((byClient.count ?? 0) >= LIMITS.perClient.max || (byPhone.count ?? 0) >= LIMITS.perPhone.max) {
    return { ok: false, reason: "rate_limited" };
  }

  // 2. The product must be live (public view), and the variant must belong to it.
  const [{ data: product, error: e1 }, { data: variants, error: e2 }, { data: categories, error: e3 }, { data: settings, error: e4 }] = await Promise.all([
    pub.from("storefront_products").select("id, name, slug, primary_category_id, inquiry_whatsapp, availability").eq("id", input.productId).maybeSingle(),
    pub.from("storefront_product_variants").select("id, options, sort_order, availability").eq("product_id", input.productId).order("sort_order"),
    pub.from("storefront_categories").select("id, parent_id, name, inquiry_whatsapp"),
    pub.from("storefront_settings").select("key, value").eq("key", "inquiry.whatsapp_default"),
  ]);
  if (e1 || e2 || e3 || e4) return { ok: false, reason: "failed" }; // a hiccup, not "not available"
  if (!product) return { ok: false, reason: "not_found" };
  let variantLabel: string | null = null;
  let availability: string = product.availability;
  if (input.variantId) {
    const v = (variants ?? []).find((x) => x.id === input.variantId);
    if (!v) return { ok: false, reason: "not_found" };
    availability = v.availability ?? availability;
    const axes = orderedAxes((variants ?? []) as { options: Record<string, string> }[]);
    variantLabel = axes.map((a) => `${a.name}: ${(v.options as Record<string, string>)[a.name]}`).join(", ").slice(0, 200); // DB limit
  }

  // Sold out: it can't be ordered (the page only offers "Ask when it's back" then).
  if (input.intent === "order" && availability === "out_of_stock") return { ok: false, reason: "sold_out" };

  // 3. Which WhatsApp number (product → category chain → site default).
  const siteDefault = typeof settings?.[0]?.value === "string" ? (settings[0].value as string) : null;
  const route = routeInquiry(
    product.inquiry_whatsapp,
    product.primary_category_id,
    (categories ?? []).map((c) => ({ id: c.id, parentId: c.parent_id, name: c.name, inquiryWhatsapp: c.inquiry_whatsapp })),
    siteDefault,
  );
  if (input.channel === "whatsapp" && !route.number) return { ok: false, reason: "no_number" };

  // 4. Contact (one per phone number) — so repeat customers are recognised.
  let contactId: string | null = null;
  if (input.phone) {
    const { data: existing, error: contactError } = await admin.from("contacts").select("id, name").eq("phone_e164", input.phone).maybeSingle();
    if (contactError) return { ok: false, reason: "failed" };
    if (existing) {
      contactId = existing.id;
      await admin.from("contacts").update({ last_inquiry_at: new Date().toISOString(), ...(input.name && !existing.name && { name: input.name }) }).eq("id", existing.id);
    } else {
      const { data: created } = await admin.from("contacts")
        .insert({ phone_e164: input.phone, name: input.name, last_inquiry_at: new Date().toISOString() })
        .select("id").single();
      // Two inquiries from a new number at the same moment: the other one created it first.
      contactId = created?.id
        ?? (await admin.from("contacts").select("id").eq("phone_e164", input.phone).maybeSingle()).data?.id
        ?? null;
    }
  }

  // 5. Save the inquiry.
  const { data: saved, error } = await admin.from("inquiries").insert({
    product_id: product.id,
    variant_id: input.variantId,
    contact_id: contactId,
    intent: input.intent,
    quantity: input.intent === "order" ? input.quantity : null,
    channel: input.channel,
    phone_e164: input.phone,
    name: input.name,
    message: input.message,
    product_name: product.name,
    variant_label: variantLabel,
    whatsapp_to: input.channel === "whatsapp" ? route.number : null,
    source_path: input.sourcePath,
    client_hash: hash,
  }).select("ref_code").single();
  if (error?.message === "inquiry_rate_limited") return { ok: false, reason: "rate_limited" };
  if (error?.message === "inquiry_site_busy") return { ok: false, reason: "busy" };
  if (error || !saved) return { ok: false, reason: "failed" };

  // 6. The WhatsApp message the visitor sends (they can edit it before sending).
  let waUrl: string | null = null;
  if (input.channel === "whatsapp" && route.number) {
    const link = `${publicEnv.NEXT_PUBLIC_SITE_URL}/p/${product.slug}`;
    const item = `*${product.name}*${variantLabel ? ` (${variantLabel})` : ""}`;
    const lines = [
      input.intent === "order"
        ? `Hi! I'd like to order ${item}${input.quantity && input.quantity > 1 ? ` × ${input.quantity}` : ""}.`
        : `Hi! I have a question about ${item}.`,
      input.message ?? "",
      `Ref: ${saved.ref_code}`,
      link,
    ].filter(Boolean);
    waUrl = `https://wa.me/${route.number.replace(/\D/g, "")}?text=${encodeURIComponent(lines.join("\n"))}`;
  }
  return { ok: true, ref: saved.ref_code, waUrl, phone: input.phone };
}
