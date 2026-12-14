import "server-only";
import { cache } from "react";
import { supabaseCatalog } from "./supabase-source";
import { routeInquiry } from "@/lib/inquiry-routing";
import { SLUG_RE } from "@/lib/slug";
import { PAGE_SIZE } from "./pagination";
import type { Category, Product } from "./types";

export type * from "./types";

// The real catalogue from Supabase (public storefront_* views only).
const source = supabaseCatalog;

export const getCategories = cache(async () =>
  (await source.listCategories()).toSorted((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
);
export const getProducts = cache(() => source.listProducts());
export const getEdits = cache(() => source.listEdits());
export const getSiteWhatsapp = cache(() => source.siteWhatsapp());

/** The WhatsApp number a product's inquiry goes to: product → category chain → site default (D28). */
export async function getInquiryRoute(product: Product) {
  const [categories, siteDefault] = await Promise.all([getCategories(), getSiteWhatsapp()]);
  return routeInquiry(product.inquiryWhatsapp, product.primaryCategoryId, categories, siteDefault);
}

export async function getTopCategories() {
  return (await getCategories()).filter((c) => c.parentId === null);
}

/**
 * Addresses that can't possibly exist (bad characters, too long, too deep) are refused
 * BEFORE the catalogue is loaded, so junk URLs from bots cost almost nothing.
 */
const validSlug = (s: string) => s.length <= 120 && SLUG_RE.test(s);
const validPath = (p: string) => p.length <= 600 && p.split("/").length <= 8 && p.split("/").every(validSlug);

export async function getCategoryByPath(path: string) {
  if (!validPath(path)) return null;
  return (await getCategories()).find((c) => c.path === path) ?? null;
}

export async function getChildCategories(id: string) {
  return (await getCategories()).filter((c) => c.parentId === id);
}

/** Root → … → category, for breadcrumbs. */
export async function getCategoryTrail(category: Category) {
  const all = await getCategories();
  const trail: Category[] = [category];
  let cur = category;
  while (cur.parentId) {
    const parent = all.find((c) => c.id === cur.parentId);
    if (!parent) break;
    trail.unshift(parent);
    cur = parent;
  }
  return trail;
}

/** The ids of a category and all its descendants. */
async function subtreeIds(category: Category) {
  return (await getCategories())
    .filter((c) => c.path === category.path || c.path.startsWith(category.path + "/"))
    .map((c) => c.id);
}

/** Products in a category OR any of its descendants. */
export async function getProductsInCategory(category: Category) {
  const ids = new Set(await subtreeIds(category));
  return (await getProducts()).filter((p) => p.categoryIds.some((id) => ids.has(id)));
}

/**
 * One page of a category (and its descendants), newest first (D38). Only that page's products
 * are loaded, so a category with 500 pieces still sends just 24 to the page.
 */
export const getCategoryPage = cache(async (category: Category, page: number) =>
  source.categoryPage(await subtreeIds(category), PAGE_SIZE, (page - 1) * PAGE_SIZE),
);

/** How many live products each category holds, counting its descendants (for the sitemap's page 2, 3…). */
export async function getCategoryProductCounts() {
  const [categories, products] = await Promise.all([getCategories(), getProducts()]);
  const pathOf = new Map(categories.map((c) => [c.id, c.path]));
  return new Map(
    categories.map((c) => [
      c.id,
      products.filter((p) =>
        p.categoryIds.some((id) => {
          const path = pathOf.get(id);
          return path !== undefined && (path === c.path || path.startsWith(c.path + "/"));
        }),
      ).length,
    ]),
  );
}

export async function getProductBySlug(slug: string) {
  if (!validSlug(slug)) return null;
  return (await getProducts()).find((p) => p.slug === slug) ?? null;
}

export async function getFeaturedProducts(limit = 8) {
  return (await getProducts()).filter((p) => p.isFeatured).slice(0, limit);
}

export async function getEditBySlug(slug: string) {
  if (!validSlug(slug)) return null;
  const edit = (await getEdits()).find((e) => e.slug === slug);
  if (!edit) return null;
  const products = await getProducts();
  return { ...edit, products: edit.productIds.map((id) => products.find((p) => p.id === id)).filter((p): p is Product => !!p) };
}

/**
 * Related products: same categories first, then widen to the parent, grandparent…
 * so the row is always full (e.g. a track pant falls back to other Fashion pieces).
 */
export async function getRelatedProducts(product: Product, limit = 4) {
  const categories = await getCategories();
  const products = (await getProducts()).filter((p) => p.id !== product.id);
  const picked: Product[] = [];
  const add = (list: Product[]) => {
    for (const p of list) if (picked.length < limit && !picked.includes(p)) picked.push(p);
  };

  add(products.filter((p) => p.categoryIds.some((id) => product.categoryIds.includes(id))));
  let cur = categories.find((c) => c.id === product.primaryCategoryId);
  while (picked.length < limit && cur) {
    add(await getProductsInCategory(cur).then((list) => list.filter((p) => p.id !== product.id)));
    cur = categories.find((c) => c.id === cur!.parentId);
  }
  return picked;
}

/** Lowest visible price across variants, or the product price. NULL when not public. */
export function displayPrice(p: Product): number | null {
  if (p.priceMode !== "show") return null;
  const prices = p.variants.map((v) => v.pricePaise).filter((x): x is number => x !== null);
  return prices.length ? Math.min(...prices) : p.pricePaise;
}
