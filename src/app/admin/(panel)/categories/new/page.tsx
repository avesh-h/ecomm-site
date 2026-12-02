import type { Metadata } from "next";
import Link from "next/link";
import { loadAdminCategories } from "@/lib/admin/categories";
import { loadSiteDefaultWhatsapp } from "@/lib/admin/settings";
import { requireStaff } from "@/lib/auth/staff";
import { CategoryForm } from "../category-form";

export const metadata: Metadata = { title: "Add category" };

export default async function NewCategoryPage({ searchParams }: PageProps<"/admin/categories/new">) {
  await requireStaff("catalog.manage");
  const [all, sp, siteDefault] = await Promise.all([loadAdminCategories(), searchParams, loadSiteDefaultWhatsapp()]);
  const parent = typeof sp.parent === "string" && all.some((c) => c.id === sp.parent) ? sp.parent : null;

  return (
    <div className="max-w-5xl">
      <Link href="/admin/categories" className="eyebrow link-quiet text-[10px]">← Categories</Link>
      <h1 className="mt-4 font-serif text-4xl font-light">Add category</h1>
      <div className="mt-10">
        <CategoryForm
          initial={{ name: "", slug: "", parentId: parent, status: "active", description: "", seoTitle: "", seoDescription: "", inquiryWhatsapp: "", imageUrl: null }}
          routing={all.map((c) => ({ id: c.id, parentId: c.parentId, name: c.name, inquiryWhatsapp: c.inquiryWhatsapp }))}
          siteDefault={siteDefault}
          parentOptions={all.map((c) => ({ id: c.id, label: `${"— ".repeat(c.depth)}${c.name}`, path: c.path }))}
        />
      </div>
    </div>
  );
}
