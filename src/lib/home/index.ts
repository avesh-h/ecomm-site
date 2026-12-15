import "server-only";
import { cache } from "react";
import {
  getCategories, getProducts, getProductsInCategory, getTopCategories,
  type Category, type Product, type ProductImage,
} from "@/lib/catalog";
import { storageImageBase } from "@/lib/images/storage";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import {
  parseContent, type CategoriesContent, type HeroContent, type PhotoSlot, type ProductsContent,
  type QuoteContent, type SpotlightContent,
} from "./schema";

/*
 * The home page, built from the sections staff manage in Admin → Content → Home page (D35).
 * Reads ONLY the public storefront_home_* views (visible sections; items for live products only)
 * and the public catalogue. Everything here is turned into ready-to-show blocks.
 */

/** A photo on the home page; `href` set when it's a product's photo (links to the product). */
export interface HomePhoto { image: ProductImage; href: string | null; alt: string }

export type HomeBlock =
  | { id: string; type: "hero"; content: HeroContent; photos: (HomePhoto | null)[] }
  | { id: string; type: "categories"; content: CategoriesContent; categories: { category: Category; cover: ProductImage | undefined }[] }
  | { id: string; type: "products"; content: ProductsContent; products: Product[] }
  | { id: string; type: "spotlight"; content: SpotlightContent; photos: (HomePhoto | null)[] }
  | { id: string; type: "quote"; content: QuoteContent };

type SectionRow = { id: string; type: string; sort_order: number; content: unknown };
type ItemRow = { section_id: string; product_id: string | null; category_id: string | null; sort_order: number };

async function read<T>(view: string, columns: string): Promise<T[]> {
  const { data, error } = await createSupabasePublicClient().from(view).select(columns).limit(2000);
  if (error) throw new Error(`Home page read failed (${view}): ${error.message}`);
  return (data ?? []) as unknown as T[];
}

/** Featured products, or the newest ones if nothing is featured yet. */
async function featuredOrNewest(limit: number) {
  const all = await getProducts();
  const featured = all.filter((p) => p.isFeatured);
  return (featured.length ? featured : all).slice(0, limit);
}

function resolvePhoto(slot: PhotoSlot, products: Map<string, Product>): HomePhoto | null {
  if (!slot) return null;
  if (slot.kind === "upload") {
    return {
      image: { id: slot.path, src: storageImageBase(slot.path), alt: "", width: 1200, height: 1500, tone: slot.tone ?? undefined },
      href: null, alt: "",
    };
  }
  const p = products.get(slot.productId);
  const image = p?.images[0];
  return p && image ? { image, href: `/p/${p.slug}`, alt: image.alt || p.name } : null;
}

export const getHomeBlocks = cache(async (): Promise<HomeBlock[]> => {
  let sections: SectionRow[], items: ItemRow[];
  try {
    [sections, items] = await Promise.all([
      read<SectionRow>("storefront_home_sections", "id, type, sort_order, content"),
      read<ItemRow>("storefront_home_section_items", "section_id, product_id, category_id, sort_order"),
    ]);
  } catch (e) {
    // CI builds have no database: build an empty page, it fills in on the first visit (ISR).
    if (process.env.NEXT_PHASE === "phase-production-build") return [];
    throw e;
  }

  const [products, categories] = await Promise.all([getProducts(), getCategories()]);
  const productById = new Map(products.map((p) => [p.id, p]));
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const itemsOf = (id: string) => items.filter((i) => i.section_id === id).toSorted((a, b) => a.sort_order - b.sort_order);

  const blocks: HomeBlock[] = [];
  for (const row of sections.toSorted((a, b) => a.sort_order - b.sort_order)) {
    const s = parseContent(row.type, row.content);
    if (!s) continue; // unreadable content: skip rather than break the page

    switch (s.type) {
      case "hero": {
        // Empty photo slots show featured products' photos (1st and 3rd, as before).
        const fallback = await featuredOrNewest(8);
        const fill = [fallback[0], fallback[2] ?? fallback[1]];
        const photos = s.content.photos.map((slot, i) => resolvePhoto(slot, productById) ?? (() => {
          const p = fill[i];
          return p?.images[0] ? { image: p.images[0], href: `/p/${p.slug}`, alt: p.images[0].alt || p.name } : null;
        })());
        blocks.push({ id: row.id, type: "hero", content: s.content, photos });
        break;
      }
      case "categories": {
        const list = s.content.mode === "picked"
          ? itemsOf(row.id).map((i) => (i.category_id ? categoryById.get(i.category_id) : undefined)).filter((c): c is Category => !!c)
          : await getTopCategories();
        if (!list.length) break;
        // Cover = the category's own photo, else its first product's photo.
        const withCovers = await Promise.all(list.map(async (category) => ({
          category,
          cover: category.image ?? (await getProductsInCategory(category)).find((p) => p.images[0])?.images[0],
        })));
        blocks.push({ id: row.id, type: "categories", content: s.content, categories: withCovers });
        break;
      }
      case "products": {
        const { source, limit, categoryId } = s.content;
        let list: Product[] = [];
        if (source === "picked") {
          list = itemsOf(row.id).map((i) => (i.product_id ? productById.get(i.product_id) : undefined)).filter((p): p is Product => !!p);
        } else if (source === "featured") {
          list = await featuredOrNewest(limit);
        } else if (source === "newest") {
          list = products; // already newest first
        } else if (source === "category") {
          const c = categoryId ? categoryById.get(categoryId) : undefined;
          list = c ? await getProductsInCategory(c) : [];
        }
        list = list.slice(0, limit);
        if (list.length) blocks.push({ id: row.id, type: "products", content: s.content, products: list }); // empty → skipped
        break;
      }
      case "spotlight":
        blocks.push({ id: row.id, type: "spotlight", content: s.content, photos: s.content.photos.map((slot) => resolvePhoto(slot, productById)) });
        break;
      case "quote":
        blocks.push({ id: row.id, type: "quote", content: s.content });
        break;
    }
  }
  return blocks;
});
