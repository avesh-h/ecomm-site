import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { ProductGrid } from "@/components/store/product-card";
import { ProductPlate } from "@/components/store/product-plate";
import {
  getCategories,
  getCategoryByPath,
  getCategoryTrail,
  getChildCategories,
  getProductsInCategory,
} from "@/lib/catalog";
import { JsonLd, breadcrumbData, itemListData, largeImage } from "@/lib/seo/structured-data";

// Every category page is pre-built at deploy time (fast, cacheable, SEO-friendly).
export async function generateStaticParams() {
  return (await getCategories()).map((c) => ({ path: c.path.split("/") }));
}
// Pages are cached and rebuilt in the background at most once a minute (ISR).
// New products/categories added later are built on their first visit.
export const revalidate = 60;

async function load(params: Promise<{ path: string[] }>) {
  const { path } = await params;
  const category = await getCategoryByPath(path.join("/"));
  if (!category) notFound();
  return category;
}

export async function generateMetadata({ params }: PageProps<"/c/[...path]">): Promise<Metadata> {
  const category = await load(params);
  const title = category.seoTitle ?? category.name;
  const description = category.seoDescription ?? category.description ?? undefined;
  const image = largeImage(category.image?.src ?? null);
  return {
    title,
    description,
    alternates: { canonical: `/c/${category.path}` },
    openGraph: { type: "website", title, description, url: `/c/${category.path}`, ...(image && { images: [{ url: image, width: 1200, height: 1500 }] }) },
  };
}

export default async function CategoryPage({ params }: PageProps<"/c/[...path]">) {
  const category = await load(params);
  const [trail, children, products] = await Promise.all([
    getCategoryTrail(category),
    getChildCategories(category.id),
    getProductsInCategory(category),
  ]);

  return (
    <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
      <JsonLd data={[
        breadcrumbData([{ name: "Home", path: "/" }, ...trail.map((c) => ({ name: c.name, path: `/c/${c.path}` }))]),
        itemListData(products),
      ]} />
      <header className="grid gap-8 pb-14 pt-12 lg:grid-cols-12 lg:pb-20 lg:pt-20">
        <div className="lg:col-span-7">
          <Breadcrumbs
            items={[
              { name: "Home", href: "/" },
              ...trail.map((c, i) => ({ name: c.name, href: i < trail.length - 1 ? `/c/${c.path}` : undefined })),
            ]}
          />
          <h1 className="mt-8 font-serif text-5xl font-light leading-none lg:text-7xl">
            {category.name}
          </h1>
        </div>
        {category.description && (
          <p className="max-w-md self-end text-ink-soft lg:col-span-5 lg:justify-self-end" data-reveal data-reveal-delay="150">
            {category.description}
          </p>
        )}
      </header>

      {children.length > 0 &&
        (children.some((c) => c.image) ? (
          // Sub-categories as photo tiles (swipe on phones).
          <nav
            aria-label={`${category.name} sub-categories`}
            className="-mx-5 mb-20 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 sm:-mx-8 sm:scroll-px-8 sm:px-8 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-6 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden"
          >
            {children.map((c, i) => (
              <Link
                key={c.id}
                href={`/c/${c.path}`}
                className="group block w-[62%] shrink-0 snap-start sm:w-[40%] lg:w-auto"
                data-reveal={i < 2 ? undefined : ""}
                data-reveal-delay={String(i * 120)}
              >
                {/* The first tiles are the biggest thing on a phone screen: load them first, no fade-in delay. */}
                <ProductPlate image={c.image} priority={i < 2} sizes="(min-width: 1024px) 25vw, 62vw" />
                <p className="mt-4 font-serif text-2xl font-light">
                  <span className="link-quiet">{c.name}</span>
                </p>
              </Link>
            ))}
          </nav>
        ) : (
          <nav aria-label={`${category.name} sub-categories`} className="mb-14 flex flex-wrap gap-3 border-y border-line py-5" data-reveal>
            {children.map((c) => (
              <Link key={c.id} href={`/c/${c.path}`} className="btn btn-ghost min-h-11 px-5">
                {c.name}
              </Link>
            ))}
          </nav>
        ))}

      <p className="eyebrow mb-8">
        {products.length} {products.length === 1 ? "piece" : "pieces"}
      </p>

      {products.length ? (
        <ProductGrid products={products} priorityCount={children.some((c) => c.image) ? 0 : 2} />
      ) : (
        <p className="py-24 text-center font-serif text-2xl font-light text-ink-soft">
          New pieces arriving soon.
        </p>
      )}
    </div>
  );
}
