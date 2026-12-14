import "server-only";
import { storageImageBase } from "@/lib/images/storage";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import type { CatalogSource, Category, CategoryPage, Edit, Product, ProductImage } from "./types";

/*
 * The real catalogue, read from the public `storefront_*` database views ONLY.
 * The views already hide inactive items, non-public prices and anything private
 * (sourcing, cost prices, staff…). Pages that use this are ISR-cached, so the
 * database is only asked when a page is (re)built, not on every visit.
 */

type Row = Record<string, unknown>;

/** Reads a public view; with `only`, just the rows whose `column` is in that list (e.g. one page's products). */
async function all<T extends Row>(view: string, columns = "*", only?: { column: string; ids: string[] }): Promise<T[]> {
  let query = createSupabasePublicClient().from(view).select(columns);
  if (only) query = query.in(only.column, only.ids);
  const { data, error } = await query.limit(5000);
  if (error) throw new Error(`Catalog read failed (${view}): ${error.message}`);
  return (data ?? []) as unknown as T[];
}

const image = (id: string, path: string, alt: string, tone: string | null): ProductImage => ({
  id, src: storageImageBase(path), alt, width: 1200, height: 1500, tone: tone ?? undefined,
});

/** Attribute values are JSON: "Cotton", 14, ["Red","Blue"]… → readable text. */
function attrText(value: unknown, unit: string | null): string {
  const text = Array.isArray(value) ? value.join(", ") : String(value ?? "");
  return unit && typeof value === "number" ? `${text} ${unit}` : text;
}

async function loadCategories(): Promise<Category[]> {
  const rows = await all<{
    id: string; parent_id: string | null; name: string; slug: string; path: string; depth: number;
    description: string | null; image_path: string | null; image_tone: string | null; sort_order: number;
    seo_title: string | null; seo_description: string | null; inquiry_whatsapp: string | null;
  }>("storefront_categories", "id, parent_id, name, slug, path, depth, description, image_path, image_tone, sort_order, seo_title, seo_description, inquiry_whatsapp");
  return rows.map((r) => ({
    id: r.id, parentId: r.parent_id, name: r.name, slug: r.slug, path: r.path, depth: r.depth,
    description: r.description, sortOrder: r.sort_order,
    image: r.image_path ? image(`cat-${r.id}`, r.image_path, r.name, r.image_tone) : null,
    seoTitle: r.seo_title, seoDescription: r.seo_description, inquiryWhatsapp: r.inquiry_whatsapp,
  }));
}

/** Every live product, or (with `ids`) just those products, in that order. */
async function loadProducts(ids?: string[]): Promise<Product[]> {
  if (ids && ids.length === 0) return [];
  const byId = ids && { column: "id", ids };
  const byProduct = ids && { column: "product_id", ids };
  const [products, links, images, variants, attributes] = await Promise.all([
    all<{
      id: string; name: string; slug: string; short_description: string | null; description: string | null;
      primary_category_id: string; brand: string | null; price_mode: Product["priceMode"]; price_paise: number | null;
      compare_at_price_paise: number | null; availability: Product["availability"]; is_featured: boolean;
      seo_title: string | null; seo_description: string | null; inquiry_whatsapp: string | null; created_at: string; updated_at: string;
    }>("storefront_products", "id, name, slug, short_description, description, primary_category_id, brand, price_mode, price_paise, compare_at_price_paise, availability, is_featured, seo_title, seo_description, inquiry_whatsapp, created_at, updated_at", byId),
    all<{ product_id: string; category_id: string }>("storefront_product_categories", "*", byProduct),
    all<{ id: string; product_id: string; storage_path: string; alt: string; sort_order: number; tone: string | null }>("storefront_product_images", "id, product_id, storage_path, alt, sort_order, tone", byProduct),
    all<{ id: string; product_id: string; options: Record<string, string>; price_override_paise: number | null; availability: Product["availability"]; sort_order: number }>("storefront_product_variants", "*", byProduct),
    all<{ product_id: string; name: string; unit: string | null; value: unknown }>("storefront_product_attributes", "product_id, name, unit, value", byProduct),
  ]);
  const order = ids && new Map(ids.map((id, i) => [id, i]));

  const group = <T extends { product_id: string }>(list: T[]) => {
    const m = new Map<string, T[]>();
    for (const x of list) m.set(x.product_id, [...(m.get(x.product_id) ?? []), x]);
    return m;
  };
  const linksBy = group(links), imagesBy = group(images), variantsBy = group(variants), attrsBy = group(attributes);

  return products
    // newest first (or the order asked for)
    .toSorted((a, b) => (order ? order.get(a.id)! - order.get(b.id)! : b.created_at.localeCompare(a.created_at)))
    .map((p) => ({
      id: p.id, name: p.name, slug: p.slug, shortDescription: p.short_description, description: p.description,
      primaryCategoryId: p.primary_category_id,
      categoryIds: [...new Set([p.primary_category_id, ...(linksBy.get(p.id) ?? []).map((l) => l.category_id)])],
      brand: p.brand, priceMode: p.price_mode, pricePaise: p.price_paise, compareAtPricePaise: p.compare_at_price_paise,
      availability: p.availability, isFeatured: p.is_featured,
      seoTitle: p.seo_title, seoDescription: p.seo_description, inquiryWhatsapp: p.inquiry_whatsapp,
      images: (imagesBy.get(p.id) ?? []).toSorted((a, b) => a.sort_order - b.sort_order).map((i) => image(i.id, i.storage_path, i.alt, i.tone)),
      variants: (variantsBy.get(p.id) ?? []).toSorted((a, b) => a.sort_order - b.sort_order).map((v) => ({
        id: v.id, options: v.options, availability: v.availability,
        // The view already nulls prices that aren't public.
        pricePaise: p.price_mode === "show" ? (v.price_override_paise ?? p.price_paise) : null,
      })),
      attributes: (attrsBy.get(p.id) ?? []).map((a) => ({ name: a.name, value: attrText(a.value, a.unit) })),
      createdAt: p.created_at, updatedAt: p.updated_at,
    }));
}

/**
 * One page of a category's live products, newest first (D38): the database returns just that
 * page's ids + the total (storefront_category_page), then only those products are loaded.
 */
async function loadCategoryPage(categoryIds: string[], limit: number, offset: number): Promise<CategoryPage> {
  const { data, error } = await createSupabasePublicClient()
    .rpc("storefront_category_page", { p_category_ids: categoryIds, p_limit: limit, p_offset: offset });
  if (error) {
    if (process.env.NEXT_PHASE === "phase-production-build") return { products: [], total: 0 };
    throw new Error(`Catalog read failed (category page): ${error.message}`);
  }
  const rows = (data ?? []) as { product_id: string; total: number }[];
  return { products: await loadProducts(rows.map((r) => r.product_id)), total: Number(rows[0]?.total ?? 0) };
}

async function loadEdits(): Promise<Edit[]> {
  const [edits, links] = await Promise.all([
    all<{ id: string; name: string; slug: string; description: string | null; sort_order: number }>("storefront_edits", "id, name, slug, description, sort_order"),
    all<{ edit_id: string; product_id: string; sort_order: number }>("storefront_edit_products"),
  ]);
  return edits
    .toSorted((a, b) => a.sort_order - b.sort_order)
    .map((e) => ({
      id: e.id, name: e.name, slug: e.slug, description: e.description,
      productIds: links.filter((l) => l.edit_id === e.id).toSorted((a, b) => a.sort_order - b.sort_order).map((l) => l.product_id),
    }));
}

/**
 * During `next build` the database may be unreachable (CI builds use placeholder keys).
 * Then we build with an empty catalogue: pages fill in on their first visit (ISR).
 * At runtime errors are thrown, so a failed refresh keeps serving the last good page.
 */
function buildSafe<T>(load: () => Promise<T[]>): () => Promise<T[]> {
  return async () => {
    try {
      return await load();
    } catch (e) {
      if (process.env.NEXT_PHASE === "phase-production-build") {
        console.warn(`[catalog] ${e instanceof Error ? e.message : e} — building with an empty catalogue.`);
        return [];
      }
      throw e;
    }
  };
}

/** Site default WhatsApp number (public settings view exposes only whitelisted keys). */
async function loadSiteWhatsapp(): Promise<string | null> {
  try {
    const rows = await all<{ key: string; value: unknown }>("storefront_settings", "key, value");
    const v = rows.find((r) => r.key === "inquiry.whatsapp_default")?.value;
    return typeof v === "string" ? v : null;
  } catch (e) {
    if (process.env.NEXT_PHASE === "phase-production-build") return null;
    throw e;
  }
}

export const supabaseCatalog: CatalogSource = {
  listCategories: buildSafe(loadCategories),
  listProducts: buildSafe(() => loadProducts()),
  categoryPage: loadCategoryPage,
  listEdits: buildSafe(loadEdits),
  siteWhatsapp: loadSiteWhatsapp,
};
