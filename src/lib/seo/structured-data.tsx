import { publicEnv } from "@/lib/env.public";
import type { Availability, Category, Product } from "@/lib/catalog";
import { site } from "@/lib/site";

/*
 * Structured data (schema.org JSON-LD): tells Google what a page is about, so results can show
 * breadcrumbs and "₹1,499 · In stock". Every URL is built from NEXT_PUBLIC_SITE_URL, so moving to
 * a new domain later only means changing that one setting.
 */

export const absUrl = (path: string) => new URL(path, publicEnv.NEXT_PUBLIC_SITE_URL).toString();

/** The largest stored photo (Google prefers ≥ 1200 px wide). */
export const largeImage = (src: string | null) => (src ? `${src}-1200.webp` : null);

/** Renders JSON-LD safely: "<" is escaped so text from the database can't close the script tag. */
export function JsonLd({ data }: { data: object | object[] }) {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}

const AVAILABILITY: Record<Availability, string> = {
  in_stock: "https://schema.org/InStock",
  out_of_stock: "https://schema.org/OutOfStock",
  made_to_order: "https://schema.org/MadeToOrder",
  coming_soon: "https://schema.org/PreOrder",
};

const rupees = (paise: number) => (paise / 100).toFixed(2);

export function breadcrumbData(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: absUrl(it.path) })),
  };
}

/**
 * Product + offer. Google only accepts a Product result that has a price, so products with
 * "Price on request" / hidden prices get no Product block (their breadcrumbs still appear).
 */
export function productData(product: Product, category: Category | undefined) {
  if (product.priceMode !== "show" || product.pricePaise === null) return null;
  const url = absUrl(`/p/${product.slug}`);
  const prices = product.variants.map((v) => v.pricePaise ?? product.pricePaise!).concat(product.variants.length ? [] : [product.pricePaise]);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const availability = AVAILABILITY[product.availability];
  const offers = low === high
    ? { "@type": "Offer", url, priceCurrency: "INR", price: rupees(low), availability, itemCondition: "https://schema.org/NewCondition" }
    : { "@type": "AggregateOffer", url, priceCurrency: "INR", lowPrice: rupees(low), highPrice: rupees(high), offerCount: prices.length, availability };
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    url,
    sku: product.id,
    description: product.seoDescription ?? product.shortDescription ?? product.description ?? undefined,
    image: product.images.map((i) => largeImage(i.src)).filter(Boolean),
    ...(product.brand && { brand: { "@type": "Brand", name: product.brand } }),
    ...(category && { category: category.name }),
    offers,
  };
}

/** Products listed on a category / collection page. */
/** `start` = how many items came before (page 2 of a category starts at 24). */
export function itemListData(products: Product[], start = 0) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: products.slice(0, 50).map((p, i) => ({ "@type": "ListItem", position: start + i + 1, url: absUrl(`/p/${p.slug}`), name: p.name })),
  };
}

/** Home page: who we are + the site search box Google can show. */
export function siteData() {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: site.name,
      url: absUrl("/"),
      logo: absUrl("/icons/icon-512.png"),
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: site.name,
      url: absUrl("/"),
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: `${absUrl("/search")}?q={search_term_string}` },
        "query-input": "required name=search_term_string",
      },
    },
  ];
}
