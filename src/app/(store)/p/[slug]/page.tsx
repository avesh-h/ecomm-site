import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { ProductGrid } from "@/components/store/product-card";
import {
  getCategories,
  getCategoryTrail,
  getProductBySlug,
  getProducts,
  getRelatedProducts,
} from "@/lib/catalog";
import { JsonLd, breadcrumbData, largeImage, productData } from "@/lib/seo/structured-data";
import { ProductActions } from "./product-actions";
import { ProductGallery } from "./gallery";
import { ShareButtons } from "./share-buttons";

export async function generateStaticParams() {
  return (await getProducts()).map((p) => ({ slug: p.slug }));
}
// Pages are cached and rebuilt in the background at most once a minute (ISR).
// New products/categories added later are built on their first visit.
export const revalidate = 60;

async function load(params: Promise<{ slug: string }>) {
  const product = await getProductBySlug((await params).slug);
  if (!product) notFound();
  return product;
}

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const product = await load(params);
  const title = product.seoTitle ?? product.name;
  const description = product.seoDescription ?? product.shortDescription ?? undefined;
  return {
    title,
    description,
    alternates: { canonical: `/p/${product.slug}` },
    openGraph: { type: "website", title, description, url: `/p/${product.slug}`, ...ogImage(product.images[0]?.src, product.images[0]?.alt) },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function ProductPage({ params }: PageProps<"/p/[slug]">) {
  const product = await load(params);
  const categories = await getCategories();
  const primary = categories.find((c) => c.id === product.primaryCategoryId);
  const [trail, related] = await Promise.all([
    primary ? getCategoryTrail(primary) : [],
    getRelatedProducts(product),
  ]);

  const productLd = productData(product, primary);
  return (
    <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
      <JsonLd data={[
        breadcrumbData([{ name: "Home", path: "/" }, ...trail.map((c) => ({ name: c.name, path: `/c/${c.path}` })), { name: product.name, path: `/p/${product.slug}` }]),
        ...(productLd ? [productLd] : []),
      ]} />
      <div className="pb-4 pt-4 lg:pb-8 lg:pt-12">
        <Breadcrumbs
          items={[{ name: "Home", href: "/" }, ...trail.map((c) => ({ name: c.name, href: `/c/${c.path}` }))]}
        />
      </div>

      <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
        {/* Gallery: swipe on mobile, stacked on desktop; extra photos load on demand */}
        <ProductGallery images={product.images} productName={product.name} />

        {/* Details */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-32">
            {product.brand && <p className="eyebrow mb-4">{product.brand}</p>}
            <h1 className="font-serif text-4xl font-light leading-tight lg:text-5xl">{product.name}</h1>
            {product.shortDescription && <p className="mt-5 text-ink-soft">{product.shortDescription}</p>}

            <div className="mt-10">
              <ProductActions
                productId={product.id}
                productName={product.name}
                priceMode={product.priceMode}
                basePricePaise={product.pricePaise}
                baseAvailability={product.availability}
                variants={product.variants}
              />
            </div>

            <div className="mt-12 divide-y divide-line border-y border-line">
              {product.description && (
                <details className="group" open>
                  <summary className="eyebrow flex min-h-11 cursor-pointer list-none items-center justify-between py-5 [&::-webkit-details-marker]:hidden">
                    Description <span className="transition-transform duration-700 group-open:rotate-45" aria-hidden>+</span>
                  </summary>
                  <p className="pb-5 text-ink-soft">{product.description}</p>
                </details>
              )}
              {product.attributes.length > 0 && (
                <details className="group">
                  <summary className="eyebrow flex min-h-11 cursor-pointer list-none items-center justify-between py-5 [&::-webkit-details-marker]:hidden">
                    Details <span className="transition-transform duration-700 group-open:rotate-45" aria-hidden>+</span>
                  </summary>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-8 gap-y-2 pb-5 text-sm">
                    {product.attributes.map((a) => (
                      <div key={a.name} className="contents">
                        <dt className="text-ink-faint">{a.name}</dt>
                        <dd>{a.value}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}
              <details className="group">
                <summary className="eyebrow flex min-h-11 cursor-pointer list-none items-center justify-between py-5 [&::-webkit-details-marker]:hidden">
                  How ordering works <span className="transition-transform duration-700 group-open:rotate-45" aria-hidden>+</span>
                </summary>
                <p className="pb-5 text-sm text-ink-soft">
                  Tap “Place order” (or “Ask a question” if you’re not sure yet). Nothing is paid on the website:
                  we’ll confirm availability, price and delivery with you on WhatsApp or a call, then arrange payment directly.
                </p>
              </details>
            </div>

            <div className="mt-8">
              <ShareButtons path={`/p/${product.slug}`} productName={product.name} />
            </div>
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-32 lg:mt-44" aria-labelledby="related">
          <h2 id="related" className="mb-12 font-serif text-4xl font-light" data-reveal>You may also like</h2>
          <ProductGrid products={related} />
        </section>
      )}
    </div>
  );
}

/** Share preview (WhatsApp, Facebook…): the product's main photo at 1200 × 1500. */
function ogImage(src: string | null | undefined, alt: string | undefined) {
  const url = largeImage(src ?? null);
  return url ? { images: [{ url, width: 1200, height: 1500, alt }] } : {};
}
