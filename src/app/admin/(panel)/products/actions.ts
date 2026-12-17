"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { rupees } from "@/lib/admin/money";
import { AVAILABILITIES, MAX_PHOTOS, PRICE_MODES, PRODUCT_STATUSES } from "@/lib/admin/product-options";
import { revalidateStorefront } from "@/lib/admin/revalidate";
import { withToast } from "@/lib/toasts";
import { istInputToIso } from "@/lib/admin/time";
import { MAX_AXES, MAX_COMBOS, MAX_VALUES, combinations, optionsKey } from "@/lib/admin/variants";
import { categoryMargin, marginPercent, priceFromMargin, resolvePricing } from "@/lib/admin/pricing";
import { loadCategoryMargins } from "@/lib/admin/category-pricing";
import { can } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/staff";
import { optionalPhone } from "@/lib/phone";
import { BAD_IMAGE, type ImagePair, readImagePair, removeImagePairs, uploadImagePair } from "@/lib/images/upload";
import { SLUG_RE, slugify } from "@/lib/slug";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fixFieldsMessage } from "@/lib/admin/form-errors";
import type { FormState } from "../../actions";

/*
 * Product admin actions. Same pattern as categories:
 *   requireStaff → Zod validation → write with the user's OWN session (RLS checks the role again).
 * Every write is recorded in audit_log by a database trigger.
 */

const id = z.uuid();
const optionalText = (max: number) =>
  z.string().trim().max(max, `Keep it under ${max} characters`).transform((v) => v || null);

const photoSchema = z.array(
  z.object({
    id: id.optional(), // existing photo
    key: z.string().regex(/^[a-z0-9]{1,16}$/).optional(), // new photo (files sent as photo-<key>-600/1200)
    alt: z.string().trim().min(3, "Describe each photo in a few words").max(200, "Keep photo descriptions under 200 characters"),
  }).refine((p) => Boolean(p.id) !== Boolean(p.key)),
).max(MAX_PHOTOS, `Up to ${MAX_PHOTOS} photos per product`);

const stockCount = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{1,6}$/.test(v), "Enter a whole number, like 12")
  .transform((v) => (v === "" ? 0 : Number(v)));

const variantsSchema = z
  .object({
    axes: z.array(z.object({
      name: z.string().trim().min(1, "Give every option a name (e.g. Colour)").max(40, "Keep option names under 40 characters"),
      values: z.array(z.string().trim().min(1, "Option values can’t be empty").max(40, "Keep option values under 40 characters"))
        .min(1, "Give every option at least one value").max(MAX_VALUES, `Up to ${MAX_VALUES} values per option`),
    })).max(MAX_AXES, `Up to ${MAX_AXES} options (e.g. Colour, Size, Length)`),
    rows: z.array(z.object({
      options: z.record(z.string(), z.string()),
      price: rupees,
      availability: z.enum(AVAILABILITIES),
      stock: stockCount,
      active: z.boolean(),
    })).max(MAX_COMBOS, `That makes more than ${MAX_COMBOS} variants. Remove some values.`),
  })
  .superRefine((v, ctx) => {
    const names = v.axes.map((a) => a.name.toLowerCase());
    if (new Set(names).size !== names.length) ctx.addIssue({ code: "custom", message: "Two options have the same name" });
    // The rows must be exactly the combinations of the options (nothing missing, nothing extra).
    const expected = new Set(combinations(v.axes).map(optionsKey));
    const got = v.rows.map((r) => optionsKey(r.options));
    if (got.length !== expected.size || got.some((k) => !expected.has(k))) {
      ctx.addIssue({ code: "custom", message: "The variant list is out of date. Please check it and save again." });
    }
  });
type VariantsInput = z.infer<typeof variantsSchema>;

function parseVariants(raw: FormDataEntryValue | null) {
  try {
    return variantsSchema.safeParse(JSON.parse(typeof raw === "string" && raw ? raw : '{"axes":[],"rows":[]}'));
  } catch {
    return variantsSchema.safeParse(null);
  }
}

/** With stock tracking on, availability follows the count: 0 → unavailable; >0 → never "unavailable". */
function stockedAvailability(chosen: (typeof AVAILABILITIES)[number], track: boolean, qty: number) {
  if (!track) return chosen;
  if (qty === 0) return "out_of_stock" as const;
  return chosen === "out_of_stock" ? ("in_stock" as const) : chosen;
}

const schema = z.object({
  id: id.optional(),
  name: z.string().trim().min(1, "Enter a name").max(160, "Keep the name under 160 characters"),
  slug: z.string().trim().max(120, "Keep the web address under 120 characters"),
  brand: optionalText(80),
  shortDescription: optionalText(300),
  description: optionalText(5000),
  primaryCategoryId: id.or(z.literal("")).refine((v) => v !== "", "Choose a category"),
  extraCategoryIds: z.array(id, "One of the extra categories isn’t valid. Please reload the page.").max(20, "Choose up to 20 extra categories"),
  priceMode: z.enum(PRICE_MODES, "Choose how the price is shown"),
  price: rupees,
  compareAtPrice: rupees,
  availability: z.enum(AVAILABILITIES, "Choose availability"),
  status: z.enum(PRODUCT_STATUSES, "Choose a status"),
  isFeatured: z.boolean(),
  trackStock: z.boolean(),
  stockQty: stockCount,
  publishAt: z.string().trim().refine((v) => v === "" || istInputToIso(v) !== null, "Pick a date and time")
    .transform((v) => (v ? istInputToIso(v) : null)),
  seoTitle: optionalText(70),
  seoDescription: optionalText(170),
  inquiryWhatsapp: optionalPhone,
});

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

function parsePhotos(raw: FormDataEntryValue | null) {
  try {
    return photoSchema.safeParse(JSON.parse(typeof raw === "string" ? raw : "[]"));
  } catch {
    return photoSchema.safeParse(null);
  }
}

// ── Save (create / edit) ─────────────────────────────────────────────────────────────

export async function saveProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  const staff = await requireStaff("catalog.manage");
  // 🔒 Source price + margin (D37): only roles that may see sourcing, and only when the form showed them.
  const withPricing = can(staff.role, "sourcing.view") && formData.get("pricingShown") === "1";

  const text = (k: string) => (formData.get(k) as string | null) ?? "";
  const parsed = schema.safeParse({
    id: formData.get("id") || undefined,
    name: text("name"),
    slug: text("slug"),
    brand: text("brand"),
    shortDescription: text("shortDescription"),
    description: text("description"),
    primaryCategoryId: text("primaryCategoryId"),
    extraCategoryIds: formData.getAll("extraCategoryIds"),
    priceMode: text("priceMode"),
    price: text("price"),
    compareAtPrice: text("compareAtPrice"),
    availability: text("availability"),
    status: text("status"),
    isFeatured: formData.get("isFeatured") === "on",
    trackStock: formData.get("trackStock") === "on",
    stockQty: text("stockQty"),
    publishAt: text("publishAt"),
    seoTitle: text("seoTitle"),
    seoDescription: text("seoDescription"),
    inquiryWhatsapp: text("inquiryWhatsapp"),
  });
  const photos = parsePhotos(formData.get("photos"));
  const variants = parseVariants(formData.get("variants"));

  // 🔒 D42: following the category margin → the price is worked out here, never taken from the browser.
  const followCategory = formData.get("followCategory") === "on";
  const sourcePrice = rupees.safeParse(text("sourcePrice"));
  let lockedMargin: number | null = null;
  if (withPricing && followCategory && sourcePrice.success && sourcePrice.data !== null && z.uuid().safeParse(text("primaryCategoryId")).success) {
    try {
      lockedMargin = categoryMargin(text("primaryCategoryId"), await loadCategoryMargins())?.margin ?? null;
    } catch {
      return { error: "Couldn’t read the category margin. Please try again." };
    }
  }
  const lockedPrice = lockedMargin === null ? null : priceFromMargin(sourcePrice.data!, lockedMargin);

  // Rules that need more than one field. Checked on the raw input too, so every
  // problem is shown at once (not one batch per save).
  const price = lockedPrice === null ? rupees.safeParse(text("price")) : ({ success: true, data: lockedPrice } as const);
  const compareAt = rupees.safeParse(text("compareAtPrice"));
  const slug = text("slug").trim() ? text("slug").trim().toLowerCase() : slugify(text("name"));
  const errors: Record<string, string[]> = {};
  if (text("name").trim() && !SLUG_RE.test(slug)) errors.slug = ["Use lowercase letters, numbers and single dashes (e.g. lace-trim-gold)"];
  else if (slug.length > 120) errors.slug = ["Keep the web address under 120 characters"];
  if (text("priceMode") === "show" && price.success && price.data === null) errors.price = ["Enter a price, or choose “Price on request”"];
  if (text("priceMode") === "show" && price.success && price.data === 0) {
    errors.price = [lockedPrice === null ? "A shown price must be more than ₹0, or choose “Price on request”"
      : "The category margin makes this ₹0. Untick “Use the category margin” and set the price yourself."];
  }
  if (compareAt.success && compareAt.data !== null && price.success && (price.data === null || compareAt.data <= price.data)) {
    errors.compareAtPrice = ["The “was” price must be higher than the price"];
  }
  if (text("status") === "active" && photos.success && photos.data.length === 0) errors.photos = ["Add at least one photo before making it live"];
  const margin = marginPercent.safeParse(text("margin"));
  if (withPricing) {
    if (!sourcePrice.success) errors.sourcePrice = [sourcePrice.error.issues[0].message];
    if (!margin.success) errors.margin = [margin.error.issues[0].message];
    else if (margin.data !== null && sourcePrice.success && sourcePrice.data === null) errors.margin = ["Add the source price too, or clear the margin"];
  }

  if (!parsed.success || !photos.success || !variants.success || Object.keys(errors).length) {
    const fieldErrors = parsed.success ? {} : z.flattenError(parsed.error).fieldErrors;
    const photoMessage = photos.success ? undefined : photos.error.issues[0]?.message;
    const variantIssue = variants.success ? undefined : variants.error.issues[0];
    const variantMessage = variantIssue && (
      variantIssue.path.includes("stock") ? "Variant stock must be a whole number, like 12"
      : variantIssue.path.includes("price") ? "Variant prices must be amounts like 1499"
      : variantIssue.message.startsWith("Invalid") ? "Please check the variants" : variantIssue.message);
    const all = {
      ...errors, ...fieldErrors,
      ...(photoMessage && { photos: [photoMessage] }),
      ...(variantMessage && { variants: [variantMessage] }),
    } as Record<string, string[]>;
    return { fieldErrors: all, error: fixFieldsMessage(all, SHOWN_FIELDS) };
  }
  const v = parsed.data;

  // Read the new photo files (already resized to WebP in the browser).
  const newFiles = new Map<string, { files: ImagePair; tone: string | null }>();
  for (const p of photos.data) {
    if (!p.key) continue;
    const r = await readImagePair(formData, `photo-${p.key}-`);
    if (r.error || !r.files) return { error: BAD_IMAGE };
    newFiles.set(p.key, { files: r.files, tone: r.tone ?? null });
  }

  const supabase = await createSupabaseServerClient();

  // Existing photos must belong to THIS product (never trust ids from the browser).
  let oldImages: { id: string; storage_path: string }[] = [];
  if (v.id) {
    const { data: existing } = await supabase.from("products").select("id, product_images(id, storage_path)").eq("id", v.id).maybeSingle();
    if (!existing) return { error: "This product no longer exists." };
    oldImages = existing.product_images as typeof oldImages;
    const known = new Set(oldImages.map((i) => i.id));
    if (photos.data.some((p) => p.id && !known.has(p.id))) return { error: "The photos changed in another tab. Please reload the page." };
  }

  // Upload new photos first; if anything later fails, they're removed again.
  const uploaded = new Map<string, string>();
  try {
    for (const [key, { files }] of newFiles) uploaded.set(key, await uploadImagePair(supabase, "products", files));
  } catch {
    await removeImagePairs(supabase, [...uploaded.values()]);
    return { error: "Uploading the photos failed. Please try again." };
  }

  // Stock: with variants, the product total is the sum of the variants that are on sale.
  const vRows = variants.data.rows;
  const sold = vRows.filter((r) => r.active);
  const totalStock = vRows.length ? sold.reduce((n, r) => n + r.stock, 0) : v.stockQty;
  let availability = stockedAvailability(v.availability, v.trackStock, totalStock);
  if (vRows.length && sold.length && sold.every((r) => stockedAvailability(r.availability, v.trackStock, r.stock) === "out_of_stock")) {
    availability = "out_of_stock";
  }

  const row = {
    name: v.name,
    slug,
    brand: v.brand,
    short_description: v.shortDescription,
    description: v.description,
    primary_category_id: v.primaryCategoryId,
    price_mode: v.priceMode,
    price_paise: lockedPrice ?? v.price,
    compare_at_price_paise: v.compareAtPrice,
    availability,
    status: v.status,
    is_featured: v.isFeatured,
    track_stock: v.trackStock,
    stock_qty: v.trackStock ? totalStock : null,
    publish_at: v.publishAt,
    seo_title: v.seoTitle,
    seo_description: v.seoDescription,
    inquiry_whatsapp: v.inquiryWhatsapp,
  };
  const result = v.id
    ? await supabase.from("products").update(row).eq("id", v.id).select("id").maybeSingle()
    : await supabase.from("products").insert(row).select("id").maybeSingle();

  if (result.error || !result.data) {
    await removeImagePairs(supabase, [...uploaded.values()]);
    const e = result.error;
    if (e?.code === "23505") return { fieldErrors: { slug: ["Another product already uses this web address"] } };
    if (e?.code === "23503") return { fieldErrors: { primaryCategoryId: ["That category no longer exists"] } };
    if (e?.code === "23514") return { error: "Some details aren’t in the right format. Please check the fields and try again." };
    if (!e) return { error: "This product no longer exists. It may have been deleted in another tab." };
    return { error: "Couldn't save the product. Please try again." };
  }
  const productId: string = result.data.id;

  const ok =
    (await syncCategories(supabase, productId, v.primaryCategoryId, v.extraCategoryIds)) &&
    (await syncPhotos(supabase, productId, photos.data, uploaded, oldImages, newFiles)) &&
    (await syncVariants(supabase, productId, variants.data, v.trackStock)) &&
    (!withPricing || (await syncPricing(supabase, productId, sourcePrice.success ? sourcePrice.data : null,
      lockedMargin ?? (margin.success ? margin.data : null), lockedPrice ?? v.price, followCategory)));

  revalidatePath("/admin/products");
  revalidateStorefront();
  redirect(withToast(`/admin/products/${productId}`, ok ? "saved" : "partly-saved"));
}

/** Makes product_variants match the form: update matching combinations, add new ones, remove the rest. */
async function syncVariants(supabase: Supabase, productId: string, input: VariantsInput, trackStock: boolean) {
  const { data: existing, error } = await supabase.from("product_variants").select("id, options").eq("product_id", productId);
  if (error) return false;
  const byKey = new Map((existing ?? []).map((e) => [optionsKey(e.options as Record<string, string>), e.id as string]));
  const wanted = new Set<string>();
  const results = await Promise.all(
    input.rows.map((r, sort_order) => {
      const key = optionsKey(r.options);
      wanted.add(key);
      const data = {
        options: r.options,
        price_override_paise: r.price,
        availability: stockedAvailability(r.availability, trackStock, r.stock),
        track_stock: trackStock,
        stock_qty: trackStock ? r.stock : null,
        status: r.active ? "active" : "inactive",
        sort_order,
      };
      const id = byKey.get(key);
      return id
        ? supabase.from("product_variants").update(data).eq("id", id).eq("product_id", productId)
        : supabase.from("product_variants").insert({ ...data, product_id: productId });
    }),
  );
  const removed = [...byKey].filter(([key]) => !wanted.has(key)).map(([, id]) => id);
  const del = removed.length ? await supabase.from("product_variants").delete().in("id", removed) : { error: null };
  return !results.some((r) => r.error) && !del.error;
}

/** 🔒 D37: one private row per product; none when the price is typed by hand. D42: + follows its category or not. */
async function syncPricing(
  supabase: Supabase, productId: string, sourcePaise: number | null, margin: number | null, pricePaise: number | null, followsCategory: boolean,
) {
  const r = resolvePricing(sourcePaise, margin, pricePaise);
  const res = r.sourcePaise === null
    ? await supabase.from("product_pricing").delete().eq("product_id", productId)
    : await supabase.from("product_pricing").upsert(
        { product_id: productId, source_price_paise: r.sourcePaise, margin_percent: r.margin, follows_category: followsCategory },
        { onConflict: "product_id" },
      );
  return !res.error;
}

/** Memberships = primary + extras. (A DB trigger always adds the primary too.) */
async function syncCategories(supabase: Supabase, productId: string, primary: string, extras: string[]) {
  const wanted = [...new Set([primary, ...extras])];
  const del = await supabase
    .from("product_categories")
    .delete()
    .eq("product_id", productId)
    .not("category_id", "in", `(${wanted.join(",")})`);
  const ins = await supabase
    .from("product_categories")
    .upsert(wanted.map((category_id) => ({ product_id: productId, category_id })), {
      onConflict: "product_id,category_id",
      ignoreDuplicates: true,
    });
  return !del.error && !ins.error;
}

/** Makes product_images match the form: removes dropped photos, updates order/alt, adds new ones. */
async function syncPhotos(
  supabase: Supabase,
  productId: string,
  photos: z.infer<typeof photoSchema>,
  uploaded: Map<string, string>,
  oldImages: { id: string; storage_path: string }[],
  newFiles: Map<string, { tone: string | null }>,
) {
  const keep = new Set(photos.flatMap((p) => (p.id ? [p.id] : [])));
  const dropped = oldImages.filter((i) => !keep.has(i.id));
  let ok = true;

  if (dropped.length) {
    const { error } = await supabase.from("product_images").delete().in("id", dropped.map((i) => i.id));
    if (error) ok = false;
    else await removeImagePairs(supabase, dropped.map((i) => i.storage_path));
  }

  const results = await Promise.all(
    photos.map((p, sort_order) =>
      p.id
        ? supabase.from("product_images").update({ alt: p.alt, sort_order }).eq("id", p.id).eq("product_id", productId)
        : supabase.from("product_images").insert({
            product_id: productId,
            storage_path: uploaded.get(p.key!)!,
            widths: [600, 900, 1200],
            width: 1200,
            height: 1500,
            alt: p.alt,
            sort_order,
            tone: newFiles.get(p.key!)?.tone ?? null,
          }),
    ),
  );
  if (results.some((r) => r.error)) {
    ok = false;
    // A new photo whose row couldn't be saved: delete its files so nothing is left orphaned.
    const failed = photos.flatMap((p, i) => (results[i].error && p.key ? [uploaded.get(p.key)] : []));
    await removeImagePairs(supabase, failed);
  }
  return ok;
}

// ── Quick actions ────────────────────────────────────────────────────────────────────

/** Change status from the list. Going live needs a photo (and a price when it's shown). */
export async function setProductStatus(formData: FormData) {
  await requireStaff("catalog.manage");
  const back = z.string().regex(/^\/admin\/products(\?[^#]*)?$/).catch("/admin/products").parse(formData.get("back"));
  const parsed = z.object({ id, status: z.enum(PRODUCT_STATUSES) })
    .safeParse({ id: formData.get("id"), status: formData.get("status") });
  if (!parsed.success) redirect(withToast(back, "bad-request"));
  const { id: productId, status } = parsed.data;
  const supabase = await createSupabaseServerClient();

  if (status === "active") {
    const { count, error } = await supabase.from("product_images").select("id", { count: "exact", head: true }).eq("product_id", productId);
    if (error) redirect(withToast(back, "status-failed"));
    if (!count) redirect(withToast(`/admin/products/${productId}`, "needs-photo"));
  }
  const { data, error } = await supabase.from("products").update({ status }).eq("id", productId).select("id").maybeSingle();
  if (error) redirect(withToast(back, "status-failed"));
  if (!data) redirect(withToast(back, "not-found"));
  revalidatePath("/admin/products");
  revalidateStorefront();
  redirect(withToast(back, "status-saved"));
}

export async function deleteProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff("catalog.manage");
  const parsedId = id.safeParse(formData.get("id"));
  if (!parsedId.success) return { error: "Something about that request wasn’t right. Please reload the page." };
  const productId = parsedId.data;
  const supabase = await createSupabaseServerClient();

  const { data: images, error: readError } = await supabase.from("product_images").select("storage_path").eq("product_id", productId);
  if (readError) return { error: "Couldn't delete the product. Please try again." };
  const { data: gone, error } = await supabase.from("products").delete().eq("id", productId).select("id");
  if (error) return { error: "Couldn't delete the product. Please try again." };
  if (!gone?.length) return { error: "This product no longer exists. It may have been deleted in another tab." };
  await removeImagePairs(supabase, (images ?? []).map((i) => i.storage_path));

  revalidatePath("/admin/products");
  revalidateStorefront();
  redirect(withToast("/admin/products", "product-deleted"));
}

/** Fields the product form shows errors next to; anything else is spelled out at the top. */
const SHOWN_FIELDS = [
  "name", "slug", "brand", "shortDescription", "description", "primaryCategoryId", "variants", "photos", "seoTitle",
  "seoDescription", "status", "publishAt", "price", "compareAtPrice", "stockQty", "inquiryWhatsapp", "sourcePrice", "margin",
];
