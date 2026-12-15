import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { loadHomeSection, loadPickerCategories, loadPickerProducts } from "@/lib/admin/home";
import { requireStaff } from "@/lib/auth/staff";
import { SECTION_LABEL } from "@/lib/home/schema";
import { storageImageBase } from "@/lib/images/storage";
import { SectionForm } from "../section-form";

export const metadata: Metadata = { title: "Edit section" };

export default async function EditHomeSectionPage({ params }: PageProps<"/admin/content/home/[id]">) {
  await requireStaff("catalog.manage");
  const { id } = await params;
  const [s, products, categories] = await Promise.all([loadHomeSection(id), loadPickerProducts(), loadPickerCategories()]);
  if (!s) notFound();

  const photos = s.section && (s.section.type === "hero" || s.section.type === "spotlight") ? s.section.content.photos : [null, null];
  const uploadUrls = photos.map((p) => (p?.kind === "upload" ? `${storageImageBase(p.path)}-600.webp` : null)) as [string | null, string | null];

  return (
    <div className="max-w-5xl">
      <Link href="/admin/content/home" className="eyebrow link-quiet inline-flex min-h-11 items-center">← Home page</Link>
      <p className="eyebrow mt-4">{SECTION_LABEL[s.type]} section{s.isVisible ? "" : " · hidden"}</p>
      <h1 className="mb-10 mt-3 font-serif text-4xl font-light lg:text-5xl">Edit section</h1>
      {s.section ? (
        <SectionForm id={s.id} section={s.section} productIds={s.productIds} categoryIds={s.categoryIds}
          products={products} categories={categories} uploadUrls={uploadUrls} />
      ) : (
        <p className="border border-line p-6 text-sm text-ink-soft">
          This section’s saved content can’t be read, so it isn’t shown on the website. Delete it and add a new one.
        </p>
      )}
    </div>
  );
}
