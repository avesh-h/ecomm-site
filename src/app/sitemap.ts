import type { MetadataRoute } from "next";
import { getCategories, getCategoryProductCounts, getEdits, getProducts } from "@/lib/catalog";
import { categoryPageHref, pageCount } from "@/lib/catalog/pagination";
import { absUrl, largeImage } from "@/lib/seo/structured-data";

/*
 * /sitemap.xml: every public page, for Google. Built from the public catalogue (storefront views
 * only) and refreshed at most once an hour. Hidden/draft products never appear (the views skip them).
 */
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categories, products, edits, counts] = await Promise.all([
    getCategories(),
    getProducts(),
    getEdits(),
    getCategoryProductCounts(),
  ]);
  const newest = products.reduce((d, p) => (p.updatedAt > d ? p.updatedAt : d), "1970-01-01T00:00:00Z");
  return [
    { url: absUrl("/"), lastModified: newest, changeFrequency: "daily", priority: 1 },
    ...categories.map((c) => ({
      url: absUrl(`/c/${c.path}`),
      changeFrequency: "weekly" as const,
      priority: c.depth === 0 ? 0.8 : 0.7,
      ...(c.image?.src && { images: [largeImage(c.image.src)!] }),
    })),
    // Page 2, 3… of long categories (D38), so Google reaches every piece through the listings too.
    ...categories.flatMap((c) =>
      Array.from({ length: pageCount(counts.get(c.id) ?? 0) - 1 }, (_, i) => ({
        url: absUrl(categoryPageHref(c.path, i + 2)),
        changeFrequency: "weekly" as const,
        priority: 0.4,
      })),
    ),
    ...products.map((p) => ({
      url: absUrl(`/p/${p.slug}`),
      lastModified: p.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.6,
      images: p.images.map((i) => largeImage(i.src)).filter((u): u is string => Boolean(u)).slice(0, 10),
    })),
    ...edits.map((e) => ({ url: absUrl(`/edits/${e.slug}`), changeFrequency: "weekly" as const, priority: 0.5 })),
  ];
}
