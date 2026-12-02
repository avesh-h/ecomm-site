"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AVAILABILITIES, MAX_PHOTOS, PRICE_MODES, PRODUCT_STATUSES } from "@/lib/admin/product-options";
import { revalidateStorefront } from "@/lib/admin/revalidate";
import { requireStaff } from "@/lib/auth/staff";
import { BAD_IMAGE, type ImagePair, readImagePair, removeImagePairs, uploadImagePair } from "@/lib/images/upload";
import { SLUG_RE, slugify } from "@/lib/slug";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { FormState } from "../../actions";

/*
 * Product admin actions. Same pattern as categories:
 *   requireStaff → Zod validation → write with the user's OWN session (RLS checks the role again).
 * Every write is recorded in audit_log by a database trigger.
 */

const id = z.uuid();
const optionalText = (max: number) =>
  z.string().trim().max(max, `Keep it under ${max} characters`).transform((v) => v || null);

/** "1,499.50" → 149950 paise. Empty → null. */
const rupees = z
  .string()
  .trim()
  .transform((v) => v.replace(/[,\s₹]/g, ""))
  .refine((v) => v === "" || /^\d{1,9}(\.\d{1,2})?$/.test(v), "Enter an amount like 1499 or 1499.50")
  .transform((v) => (v === "" ? null : Math.round(Number(v) * 100)));

const photoSchema = z.array(
  z.object({
    id: id.optional(), // existing photo
    key: z.string().regex(/^[a-z0-9]{1,16}$/).optional(), // new photo (files sent as photo-<key>-600/1200)
    alt: z.string().trim().min(3, "Describe each photo in a few words").max(200, "Keep photo descriptions under 200 characters"),
  }).refine((p) => Boolean(p.id) !== Boolean(p.key)),
).max(MAX_PHOTOS, `Up to ${MAX_PHOTOS} photos per product`);

const schema = z.object({
  id: id.optional(),
  name: z.string().trim().min(1, "Enter a name").max(160),
  slug: z.string().trim().max(160),
  brand: optionalText(80),
  shortDescription: optionalText(300),
  description: optionalText(5000),
  primaryCategoryId: id.or(z.literal("")).refine((v) => v !== "", "Choose a category"),
  extraCategoryIds: z.array(id).max(20),
  priceMode: z.enum(PRICE_MODES),
  price: rupees,
  compareAtPrice: rupees,
  availability: z.enum(AVAILABILITIES),
  status: z.enum(PRODUCT_STATUSES),
  isFeatured: z.boolean(),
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
  await requireStaff("catalog.manage");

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
  });
  const photos = parsePhotos(formData.get("photos"));

  // Rules that need more than one field. Checked on the raw input too, so every
  // problem is shown at once (not one batch per save).
  const price = rupees.safeParse(text("price"));
  const compareAt = rupees.safeParse(text("compareAtPrice"));
  const slug = text("slug").trim() ? text("slug").trim().toLowerCase() : slugify(text("name"));
  const errors: Record<string, string[]> = {};
  if (text("name").trim() && !SLUG_RE.test(slug)) errors.slug = ["Use lowercase letters, numbers and single dashes (e.g. lace-trim-gold)"];
  if (text("priceMode") === "show" && price.success && price.data === null) errors.price = ["Enter a price, or choose “Price on request”"];
  if (compareAt.success && compareAt.data !== null && price.success && (price.data === null || compareAt.data <= price.data)) {
    errors.compareAtPrice = ["The “was” price must be higher than the price"];
  }
  if (text("status") === "active" && photos.success && photos.data.length === 0) errors.photos = ["Add at least one photo before making it live"];

  if (!parsed.success || !photos.success || Object.keys(errors).length) {
    const fieldErrors = parsed.success ? {} : z.flattenError(parsed.error).fieldErrors;
    const photoMessage = photos.success ? undefined : photos.error.issues[0]?.message;
    return {
      fieldErrors: { ...errors, ...fieldErrors, ...(photoMessage && { photos: [photoMessage] }) } as Record<string, string[]>,
    };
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

  const row = {
    name: v.name,
    slug,
    brand: v.brand,
    short_description: v.shortDescription,
    description: v.description,
    primary_category_id: v.primaryCategoryId,
    price_mode: v.priceMode,
    price_paise: v.price,
    compare_at_price_paise: v.compareAtPrice,
    availability: v.availability,
    status: v.status,
    is_featured: v.isFeatured,
  };
  const result = v.id
    ? await supabase.from("products").update(row).eq("id", v.id).select("id").maybeSingle()
    : await supabase.from("products").insert(row).select("id").maybeSingle();

  if (result.error || !result.data) {
    await removeImagePairs(supabase, [...uploaded.values()]);
    const e = result.error;
    if (e?.code === "23505") return { fieldErrors: { slug: ["Another product already uses this web address"] } };
    if (e?.code === "23503") return { fieldErrors: { primaryCategoryId: ["That category no longer exists"] } };
    return { error: "Couldn't save the product. Please try again." };
  }
  const productId: string = result.data.id;

  const ok =
    (await syncCategories(supabase, productId, v.primaryCategoryId, v.extraCategoryIds)) &&
    (await syncPhotos(supabase, productId, photos.data, uploaded, oldImages, newFiles));

  revalidatePath("/admin/products");
  revalidateStorefront();
  redirect(`/admin/products/${productId}?${ok ? "saved=1" : "partial=1"}`);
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
            widths: [600, 1200],
            width: 1200,
            height: 1500,
            alt: p.alt,
            sort_order,
            tone: newFiles.get(p.key!)?.tone ?? null,
          }),
    ),
  );
  if (results.some((r) => r.error)) ok = false;
  return ok;
}

// ── Quick actions ────────────────────────────────────────────────────────────────────

/** Change status from the list. Going live needs a photo (and a price when it's shown). */
export async function setProductStatus(formData: FormData) {
  await requireStaff("catalog.manage");
  const productId = id.parse(formData.get("id"));
  const status = z.enum(PRODUCT_STATUSES).parse(formData.get("status"));
  const back = z.string().regex(/^\/admin\/products(\?[^#]*)?$/).catch("/admin/products").parse(formData.get("back"));
  const supabase = await createSupabaseServerClient();

  if (status === "active") {
    const { count } = await supabase.from("product_images").select("id", { count: "exact", head: true }).eq("product_id", productId);
    if (!count) redirect(`/admin/products/${productId}?needsPhoto=1`);
  }
  const { error } = await supabase.from("products").update({ status }).eq("id", productId);
  if (error) redirect(`/admin/products/${productId}?statusError=1`);
  revalidatePath("/admin/products");
  revalidateStorefront();
  redirect(back);
}

export async function deleteProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff("catalog.manage");
  const productId = id.parse(formData.get("id"));
  const supabase = await createSupabaseServerClient();

  const { data: images } = await supabase.from("product_images").select("storage_path").eq("product_id", productId);
  const { error } = await supabase.from("products").delete().eq("id", productId);
  if (error) return { error: "Couldn't delete the product. Please try again." };
  await removeImagePairs(supabase, (images ?? []).map((i) => i.storage_path));

  revalidatePath("/admin/products");
  revalidateStorefront();
  redirect("/admin/products?deleted=1");
}
