import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { ProductGrid } from "@/components/store/product-card";
import { ProductPlate } from "@/components/store/product-plate";
import {
  getCategories,
  getCategoryTrail,
  getProductBySlug,
  getProducts,
  getRelatedProducts,
} from "@/lib/catalog";
import { ProductActions } from "./product-actions";

export async function generateStaticParams() {
  return (await getProducts()).map((p) => ({ slug: p.slug }));
}
export const dynamicParams = false;

async function load(params: Promise<{ slug: string }>) {
  const product = await getProductBySlug((await params).slug);
  if (!product) notFound();
  return product;
}

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const product = await load(params);
  return {
    title: product.name,
    description: product.shortDescription ?? undefined,
    alternates: { canonical: `/p/${product.slug}` },
    openGraph: { type: "website", title: product.name, description: product.shortDescription ?? undefined },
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

  return (
    <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
      <div className="pb-8 pt-8 lg:pt-12">
        <Breadcrumbs
          items={[{ name: "Home", href: "/" }, ...trail.map((c) => ({ name: c.name, href: `/c/${c.path}` })), { name: product.name }]}
        />
      </div>

      <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
        {/* Gallery: swipe on mobile, stacked on desktop */}
        <div className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 sm:-mx-8 sm:px-8 lg:col-span-7 lg:mx-0 lg:grid lg:grid-cols-2 lg:gap-4 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
          {product.images.map((image, i) => (
            <div
              key={image.id}
              className={`w-[82%] shrink-0 snap-center lg:w-auto ${i === 0 ? "lg:col-span-2" : ""}`}
              data-reveal={i === 0 ? undefined : ""}
              data-reveal-delay={String(i * 150)}
            >
              <ProductPlate image={image} priority={i === 0} sizes={i === 0 ? "(min-width: 1024px) 58vw, 82vw" : "(min-width: 1024px) 29vw, 82vw"} />
            </div>
          ))}
        </div>

        {/* Details */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-32">
            {product.brand && <p className="eyebrow mb-4">{product.brand}</p>}
            <h1 className="font-serif text-4xl font-light leading-tight lg:text-5xl">{product.name}</h1>
            {product.shortDescription && <p className="mt-5 text-ink-soft">{product.shortDescription}</p>}

            <div className="mt-10">
              <ProductActions
                priceMode={product.priceMode}
                basePricePaise={product.pricePaise}
                baseAvailability={product.availability}
                variants={product.variants}
              />
            </div>

            <div className="mt-12 divide-y divide-line border-y border-line">
              {product.description && (
                <details className="group py-5" open>
                  <summary className="eyebrow flex cursor-pointer list-none justify-between [&::-webkit-details-marker]:hidden">
                    Description <span className="transition-transform duration-700 group-open:rotate-45" aria-hidden>+</span>
                  </summary>
                  <p className="mt-4 text-ink-soft">{product.description}</p>
                </details>
              )}
              {product.attributes.length > 0 && (
                <details className="group py-5">
                  <summary className="eyebrow flex cursor-pointer list-none justify-between [&::-webkit-details-marker]:hidden">
                    Details <span className="transition-transform duration-700 group-open:rotate-45" aria-hidden>+</span>
                  </summary>
                  <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-8 gap-y-2 text-sm">
                    {product.attributes.map((a) => (
                      <div key={a.name} className="contents">
                        <dt className="text-ink-faint">{a.name}</dt>
                        <dd>{a.value}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}
              <details className="group py-5">
                <summary className="eyebrow flex cursor-pointer list-none justify-between [&::-webkit-details-marker]:hidden">
                  How ordering works <span className="transition-transform duration-700 group-open:rotate-45" aria-hidden>+</span>
                </summary>
                <p className="mt-4 text-sm text-ink-soft">
                  Tap “Inquire on WhatsApp”. We’ll confirm availability, share more photos if you like,
                  and arrange payment and delivery directly with you.
                </p>
              </details>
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
