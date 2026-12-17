import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loadAdminCategories } from "@/lib/admin/categories";
import { loadSiteDefaultWhatsapp } from "@/lib/admin/settings";
import { loadCategoryMargins } from "@/lib/admin/category-pricing";
import { can } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/staff";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Add product" };

export default async function NewProductPage() {
  const staff = await requireStaff("catalog.manage");
  const canPrice = can(staff.role, "sourcing.view");
  const [categories, siteDefault, categoryMargins] = await Promise.all([
    loadAdminCategories(), loadSiteDefaultWhatsapp(), canPrice ? loadCategoryMargins() : Promise.resolve(undefined),
  ]);
  if (categories.length === 0) redirect("/admin/products");

  return (
    <div className="max-w-5xl">
      <Link href="/admin/products" className="eyebrow link-quiet text-[10px]">← Products</Link>
      <h1 className="mt-4 font-serif text-4xl font-light">Add product</h1>
      <p className="mt-2 text-sm text-ink-faint">After saving, you can add private sourcing details (where you buy it, cost price).</p>
      <div className="mt-10">
        <ProductForm
          initial={{
            name: "", slug: "", brand: "", shortDescription: "", description: "",
            primaryCategoryId: "", extraCategoryIds: [], priceMode: "show", price: "", compareAtPrice: "",
            availability: "in_stock", status: "draft", isFeatured: false, photos: [],
            trackStock: false, stockQty: "", publishAt: "", seoTitle: "", seoDescription: "", variantAxes: [], variantRows: [], inquiryWhatsapp: "",
            pricing: canPrice ? { sourcePrice: "", margin: "", followCategory: true } : undefined,
          }}
          categories={categories.map((c) => ({ id: c.id, label: `${"— ".repeat(c.depth)}${c.name}`, depth: c.depth, active: c.status === "active" }))}
          routing={categories.map((c) => ({ id: c.id, parentId: c.parentId, name: c.name, inquiryWhatsapp: c.inquiryWhatsapp }))}
          siteDefault={siteDefault}
          categoryMargins={categoryMargins}
        />
      </div>
    </div>
  );
}
