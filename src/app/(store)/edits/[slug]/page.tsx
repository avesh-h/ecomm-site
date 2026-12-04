import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { ProductGrid } from "@/components/store/product-card";
import { getEditBySlug, getEdits } from "@/lib/catalog";
import { JsonLd, itemListData } from "@/lib/seo/structured-data";

export async function generateStaticParams() {
  return (await getEdits()).map((e) => ({ slug: e.slug }));
}
// Pages are cached and rebuilt in the background at most once a minute (ISR).
// New products/categories added later are built on their first visit.
export const revalidate = 60;

async function load(params: Promise<{ slug: string }>) {
  const edit = await getEditBySlug((await params).slug);
  if (!edit) notFound();
  return edit;
}

export async function generateMetadata({ params }: PageProps<"/edits/[slug]">): Promise<Metadata> {
  const edit = await load(params);
  const description = edit.description ?? undefined;
  return {
    title: edit.name, description, alternates: { canonical: `/edits/${edit.slug}` },
    openGraph: { type: "website", title: edit.name, description, url: `/edits/${edit.slug}` },
  };
}

export default async function EditPage({ params }: PageProps<"/edits/[slug]">) {
  const edit = await load(params);
  return (
    <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
      <header className="mx-auto max-w-2xl pb-20 pt-12 text-center lg:pb-28 lg:pt-20">
        <div className="flex justify-center">
          <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Edits" }]} />
        </div>
        <h1 className="mt-10 font-serif text-5xl font-light leading-tight lg:text-7xl" data-reveal>{edit.name}</h1>
        {edit.description && <p className="mt-6 text-ink-soft" data-reveal data-reveal-delay="150">{edit.description}</p>}
      </header>
      <JsonLd data={itemListData(edit.products)} />
      <ProductGrid products={edit.products} priorityCount={2} />
    </div>
  );
}
