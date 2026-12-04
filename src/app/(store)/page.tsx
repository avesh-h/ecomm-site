import type { Metadata } from "next";
import Link from "next/link";
import { ProductGrid } from "@/components/store/product-card";
import { ProductPlate } from "@/components/store/product-plate";
import { getEditBySlug, getEdits, getFeaturedProducts, getProducts, getProductsInCategory, getTopCategories } from "@/lib/catalog";

import { JsonLd, siteData } from "@/lib/seo/structured-data";

export const metadata: Metadata = { alternates: { canonical: "/" } };

// Cached; rebuilt in the background at most once a minute after a change (ISR).
export const revalidate = 60;

export default async function Home() {
  const [categories, featuredOnly, edits] = await Promise.all([getTopCategories(), getFeaturedProducts(8), getEdits()]);
  // Featured products (tick "Featured" in the admin); if none are featured yet, the newest ones.
  const featured = featuredOnly.length ? featuredOnly : (await getProducts()).slice(0, 8);
  // The spotlight shows the first collection (lowest sort order).
  const edit = edits[0] ? await getEditBySlug(edits[0].slug) : null;
  // Cover = the category's own photo, else its first product's image.
  const covers = await Promise.all(
    categories.map(async (c) => c.image ?? (await getProductsInCategory(c)).find((p) => p.images[0])?.images[0]),
  );

  return (
    <>
      <JsonLd data={siteData()} />
      {/* Hero — a quiet statement, not a banner */}
      <section className="mx-auto grid max-w-[1440px] gap-12 px-5 pb-24 pt-16 sm:px-8 lg:grid-cols-12 lg:px-12 lg:pb-36 lg:pt-28">
        <div className="lg:col-span-6 lg:self-end">
          <p className="eyebrow" data-reveal>New season, considered</p>
          {/* No scroll-reveal on the headline or first image: they are the LCP elements and must paint immediately. */}
          <h1 className="mt-6 font-serif text-[44px] font-light leading-[1.05] sm:text-6xl lg:text-[84px]">
            Things worth
            <br />
            <em className="font-light [font-family:var(--font-display-italic),var(--font-display)]">keeping.</em>
          </h1>
          <p className="mt-8 max-w-md text-ink-soft" data-reveal data-reveal-delay="300">
            Fabrics, objects and everyday tools, chosen slowly. See something you like?
            Ask us on WhatsApp — we&apos;ll tell you everything.
          </p>
          <div className="mt-10 flex flex-wrap gap-4" data-reveal data-reveal-delay="450">
            {categories[0] && <Link href={`/c/${categories[0].path}`} className="btn btn-solid">Explore the catalogue</Link>}
            {edit && <Link href={`/edits/${edit.slug}`} className="btn btn-ghost">{edit.name}</Link>}
          </div>
        </div>
        <div className="grid grid-cols-5 gap-4 lg:col-span-6 lg:gap-6">
          <div className="col-span-3">
            <ProductPlate image={featured[0]?.images[0]} priority sizes="(min-width: 1024px) 30vw, 60vw" />
          </div>
          <div className="col-span-2 mt-24" data-reveal data-reveal-delay="400">
            <ProductPlate image={featured[2]?.images[0]} sizes="(min-width: 1024px) 20vw, 40vw" />
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12" aria-labelledby="cats">
        <h2 id="cats" className="eyebrow mb-6 md:mb-10" data-reveal>Browse by category</h2>
        {/* Phones: 2-column grid (was one full-screen photo per category). */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6 md:gap-y-14">
          {categories.map((c, i) => (
            <Link key={c.id} href={`/c/${c.path}`} className="group block" data-reveal data-reveal-delay={String((i % 3) * 150)}>
              <ProductPlate image={covers[i]} sizes="(min-width: 768px) 33vw, 50vw" />
              <div className="mt-4 flex items-baseline justify-between gap-3 md:mt-6">
                <h3 className="font-serif text-xl font-light leading-tight md:text-3xl"><span className="link-quiet">{c.name}</span></h3>
                <span className="eyebrow hidden md:inline">Discover</span>
              </div>
              {c.description && <p className="mt-2 hidden max-w-sm text-sm text-ink-soft md:block">{c.description}</p>}
            </Link>
          ))}
        </div>
      </section>

      {/* Featured */}
      {featured.length > 0 && (
        <section className="mx-auto mt-20 max-w-[1440px] px-5 sm:px-8 lg:mt-44 lg:px-12" aria-labelledby="featured">
          <div className="mb-12 flex items-end justify-between gap-6">
            <h2 id="featured" className="font-serif text-4xl font-light lg:text-5xl" data-reveal>Currently loved</h2>
            <p className="hidden max-w-xs text-sm text-ink-soft md:block" data-reveal data-reveal-delay="150">
              The pieces our visitors keep returning to this week.
            </p>
          </div>
          <ProductGrid products={featured} />
        </section>
      )}

      {/* Edit spotlight */}
      {edit && (
        <section className="mt-20 bg-paper-deep py-16 transition-colors duration-[900ms] lg:mt-44 lg:py-36">
          <div className="mx-auto grid max-w-[1440px] items-center gap-12 px-5 sm:px-8 lg:grid-cols-2 lg:px-12">
            <div className="grid grid-cols-2 gap-4 lg:gap-6">
              {edit.products.slice(0, 2).map((p, i) => (
                <div key={p.id} className={i === 1 ? "mt-16" : ""} data-reveal data-reveal-delay={String(i * 200)}>
                  <ProductPlate image={p.images[0]} sizes="(min-width: 1024px) 25vw, 50vw" />
                </div>
              ))}
            </div>
            <div className="lg:pl-12">
              <p className="eyebrow" data-reveal>The Edit</p>
              <h2 className="mt-5 font-serif text-5xl font-light leading-tight lg:text-6xl" data-reveal data-reveal-delay="150">{edit.name}</h2>
              <p className="mt-6 max-w-md text-ink-soft" data-reveal data-reveal-delay="300">{edit.description}</p>
              <Link href={`/edits/${edit.slug}`} className="btn btn-ghost mt-10" data-reveal data-reveal-delay="450">
                View the edit
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Brand note */}
      <section className="mx-auto max-w-3xl px-5 pt-20 text-center lg:pt-44">
        <p className="font-serif text-3xl font-light leading-snug lg:text-[40px]" data-reveal>
          “We would rather show you fewer things, and tell you everything about them.”
        </p>
        <p className="eyebrow mt-8" data-reveal data-reveal-delay="200">How we choose</p>
      </section>
    </>
  );
}
