import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { loadAdminCategories, subtreeIds } from "@/lib/admin/categories";
import { loadCategoryMargins } from "@/lib/admin/category-pricing";
import { can } from "@/lib/auth/roles";
import { loadSiteDefaultWhatsapp } from "@/lib/admin/settings";
import { requireStaff } from "@/lib/auth/staff";
import { storageImageBase } from "@/lib/images/storage";
import { CategoryForm } from "../category-form";
import { DeleteCategoryForm } from "./delete-form";
import { MarginPanel } from "./margin-panel";

export const metadata: Metadata = { title: "Edit category" };

export default async function EditCategoryPage({ params, searchParams }: PageProps<"/admin/categories/[id]">) {
  const staff = await requireStaff("catalog.manage");
  const canPrice = can(staff.role, "sourcing.view"); // 🔒 margins are private (D42)
  const [{ id }, sp, all, siteDefault, margins] = await Promise.all([
    params, searchParams, loadAdminCategories(), loadSiteDefaultWhatsapp(), canPrice ? loadCategoryMargins() : Promise.resolve(null),
  ]);
  const cat = all.find((c) => c.id === id);
  if (!cat) notFound();
  const requestedMargin = typeof sp.margin === "string" ? sp.margin : undefined;

  const blocked = subtreeIds(cat.id, all); // can't move a category inside itself or its children
  return (
    <div className="max-w-5xl">
      <Link href="/admin/categories" className="eyebrow link-quiet text-[10px]">← Categories</Link>
      <h1 className="mt-4 font-serif text-4xl font-light">{cat.name}</h1>
      <p className="mt-2 text-sm text-ink-faint">
        /c/{cat.path} · {cat.productCount} product{cat.productCount === 1 ? "" : "s"} · {cat.childCount} sub-categor{cat.childCount === 1 ? "y" : "ies"}
      </p>
      <div className="mt-10">
        <CategoryForm
          initial={{
            id: cat.id, name: cat.name, slug: cat.slug, parentId: cat.parentId, status: cat.status,
            description: cat.description ?? "", seoTitle: cat.seoTitle ?? "", seoDescription: cat.seoDescription ?? "", inquiryWhatsapp: cat.inquiryWhatsapp ?? "",
            imageUrl: cat.imagePath ? `${storageImageBase(cat.imagePath)}-600.webp` : null,
          }}
          routing={all.map((c) => ({ id: c.id, parentId: c.parentId, name: c.name, inquiryWhatsapp: c.inquiryWhatsapp }))}
          siteDefault={siteDefault}
          parentOptions={all.filter((c) => !blocked.has(c.id)).map((c) => ({ id: c.id, label: `${"— ".repeat(c.depth)}${c.name}`, path: c.path }))}
        />
      </div>
      {margins && <MarginPanel categoryId={cat.id} margins={margins} requested={requestedMargin} />}
      <div className="mt-16 border-t border-line pt-8">
        <p className="eyebrow mb-3">Danger zone</p>
        <p className="mb-5 max-w-lg text-sm text-ink-soft">
          Only empty categories can be deleted. To hide a category without losing it, set Visibility to Hidden.
        </p>
        <DeleteCategoryForm id={cat.id} name={cat.name} />
      </div>
    </div>
  );
}
