import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Availability, PriceMode, ProductStatus } from "./product-options";

/*
 * Admin product loaders. Read with the signed-in staff member's session (RLS: staff may read).
 * Sourcing is NOT loaded here — it's catalog-roles-only and arrives in its own panel (step 2.3 B).
 */

export const PAGE_SIZE = 30;

export interface AdminProductRow {
  id: string;
  name: string;
  slug: string;
  status: ProductStatus;
  priceMode: PriceMode;
  pricePaise: number | null;
  isFeatured: boolean;
  categoryName: string | null;
  coverPath: string | null;
  updatedAt: string;
  stockQty: number | null; // null = not tracked
  publishAt: string | null;
  /** Live, but its "go live on" time is still in the future. */
  scheduled: boolean;
  variantCount: number;
}

/** Escapes LIKE wildcards so a search for "50%" means the text "50%". */
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

const LIST_COLUMNS =
  "id, name, slug, status, price_mode, price_paise, is_featured, updated_at, track_stock, stock_qty, publish_at, primary:categories!products_primary_category_id_fkey(name), product_images(storage_path, sort_order), product_variants(id)";

export async function loadAdminProducts(opts: {
  q?: string;
  status?: ProductStatus;
  categoryIds?: string[]; // a category plus everything below it
  page?: number;
}): Promise<{ rows: AdminProductRow[]; total: number }> {
  const supabase = await createSupabaseServerClient();
  const page = Math.max(1, opts.page ?? 1);

  // `!inner` turns the category join into a filter: only products IN one of these categories.
  const select = opts.categoryIds?.length
    ? `${LIST_COLUMNS}, product_categories!inner(category_id)`
    : LIST_COLUMNS;

  let query = supabase.from("products").select(select, { count: "exact" });
  if (opts.q) query = query.ilike("name", `%${likeEscape(opts.q)}%`);
  if (opts.status) query = query.eq("status", opts.status);
  if (opts.categoryIds?.length) query = query.in("product_categories.category_id", opts.categoryIds);

  const { data, count, error } = await query
    .order("updated_at", { ascending: false })
    .order("sort_order", { referencedTable: "product_images", ascending: true })
    .limit(1, { referencedTable: "product_images" })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error) throw new Error(`Could not load products: ${error.message}`);

  type Row = {
    id: string; name: string; slug: string; status: ProductStatus; price_mode: AdminProductRow["priceMode"];
    price_paise: number | null; is_featured: boolean; updated_at: string; track_stock: boolean; stock_qty: number | null;
    publish_at: string | null; primary: { name: string } | null; product_images: { storage_path: string }[];
    product_variants: { id: string }[];
  };
  const rows = ((data ?? []) as unknown as Row[]).map((r) => ({
    id: r.id, name: r.name, slug: r.slug, status: r.status, priceMode: r.price_mode, pricePaise: r.price_paise,
    isFeatured: r.is_featured, updatedAt: r.updated_at, categoryName: r.primary?.name ?? null,
    coverPath: r.product_images[0]?.storage_path ?? null,
    stockQty: r.track_stock ? r.stock_qty : null, publishAt: r.publish_at, variantCount: r.product_variants.length,
    scheduled: r.status === "active" && r.publish_at !== null && Date.parse(r.publish_at) > Date.now(),
  }));
  return { rows, total: count ?? 0 };
}

export interface AdminProductImage {
  id: string;
  path: string;
  alt: string;
}

export interface AdminProduct {
  id: string;
  name: string;
  slug: string;
  shortDescription: string | null;
  description: string | null;
  brand: string | null;
  primaryCategoryId: string;
  extraCategoryIds: string[];
  priceMode: PriceMode;
  pricePaise: number | null;
  compareAtPricePaise: number | null;
  availability: Availability;
  status: ProductStatus;
  isFeatured: boolean;
  trackStock: boolean;
  stockQty: number | null;
  publishAt: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  inquiryWhatsapp: string | null;
  variants: AdminVariant[];
  images: AdminProductImage[];
}

export interface AdminVariant {
  id: string;
  options: Record<string, string>;
  pricePaise: number | null; // override; null = product price
  availability: Availability;
  stockQty: number | null;
  active: boolean;
}

export async function loadAdminProduct(id: string): Promise<AdminProduct | null> {
  const supabase = await createSupabaseServerClient();
  const { data: p, error } = await supabase
    .from("products")
    .select("id, name, slug, short_description, description, brand, primary_category_id, price_mode, price_paise, compare_at_price_paise, availability, status, is_featured, track_stock, stock_qty, publish_at, seo_title, seo_description, inquiry_whatsapp, product_categories(category_id), product_images(id, storage_path, alt, sort_order), product_variants(id, options, price_override_paise, availability, stock_qty, status, sort_order)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load product: ${error.message}`); // a real failure, not "not found"
  if (!p) return null;

  return {
    id: p.id, name: p.name, slug: p.slug, shortDescription: p.short_description, description: p.description,
    brand: p.brand, primaryCategoryId: p.primary_category_id,
    extraCategoryIds: (p.product_categories as { category_id: string }[])
      .map((c) => c.category_id)
      .filter((c) => c !== p.primary_category_id),
    priceMode: p.price_mode, pricePaise: p.price_paise, compareAtPricePaise: p.compare_at_price_paise,
    availability: p.availability, status: p.status, isFeatured: p.is_featured,
    trackStock: p.track_stock, stockQty: p.stock_qty, publishAt: p.publish_at,
    seoTitle: p.seo_title, seoDescription: p.seo_description, inquiryWhatsapp: p.inquiry_whatsapp,
    variants: (p.product_variants as {
      id: string; options: Record<string, string>; price_override_paise: number | null; availability: Availability;
      stock_qty: number | null; status: string; sort_order: number;
    }[])
      .toSorted((a, b) => a.sort_order - b.sort_order)
      .map((v) => ({ id: v.id, options: v.options, pricePaise: v.price_override_paise, availability: v.availability, stockQty: v.stock_qty, active: v.status === "active" })),
    images: (p.product_images as { id: string; storage_path: string; alt: string; sort_order: number }[])
      .toSorted((a, b) => a.sort_order - b.sort_order)
      .map((i) => ({ id: i.id, path: i.storage_path, alt: i.alt })),
  };
}
