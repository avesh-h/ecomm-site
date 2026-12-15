import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loadPickerCategories, loadPickerProducts } from "@/lib/admin/home";
import { requireStaff } from "@/lib/auth/staff";
import { ADDABLE_TYPES, SECTION_LABEL, type SectionContent } from "@/lib/home/schema";
import { withToast } from "@/lib/toasts";
import { SectionForm } from "../section-form";

export const metadata: Metadata = { title: "Add section" };

/** Empty starting values for each type (the person fills in the required words). */
const BLANK = {
  products: { heading: "", text: "", source: "picked", categoryId: null, limit: 8 },
  spotlight: { eyebrow: "", heading: "", text: "", button: { label: "", href: "" }, photos: [null, null] },
  quote: { quote: "", caption: "" },
  categories: { heading: "Browse by category", mode: "all" },
} as const;

export default async function NewHomeSectionPage({ searchParams }: PageProps<"/admin/content/home/new">) {
  await requireStaff("catalog.manage");
  const { type: raw } = await searchParams;
  const type = ADDABLE_TYPES.find((t) => t === raw);
  if (!type) redirect(withToast("/admin/content/home", "bad-request"));

  const section = { type, content: BLANK[type] } as SectionContent;
  const [products, categories] = await Promise.all([loadPickerProducts(), loadPickerCategories()]);

  return (
    <div className="max-w-5xl">
      <Link href="/admin/content/home" className="eyebrow link-quiet inline-flex min-h-11 items-center">← Home page</Link>
      <h1 className="mb-10 mt-4 font-serif text-4xl font-light lg:text-5xl">Add {SECTION_LABEL[type].toLowerCase()} section</h1>
      <SectionForm section={section} productIds={[]} categoryIds={[]} products={products} categories={categories} uploadUrls={[null, null]} />
    </div>
  );
}
