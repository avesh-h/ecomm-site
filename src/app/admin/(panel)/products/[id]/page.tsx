import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { loadAdminCategories } from "@/lib/admin/categories";
import { STATUS_LABEL } from "@/lib/admin/product-options";
import { loadAdminProduct } from "@/lib/admin/products";
import { requireStaff } from "@/lib/auth/staff";
import { storageImageBase } from "@/lib/images/storage";
import { ProductForm } from "../product-form";
import { DeleteProductForm } from "./delete-form";

export const metadata: Metadata = { title: "Edit product" };

/** Paise → the rupee text shown in the form: 149900 → "1499", 149950 → "1499.50". */
const toRupees = (paise: number | null) =>
  paise === null ? "" : paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);

export default async function EditProductPage({ params, searchParams }: PageProps<"/admin/products/[id]">) {
  await requireStaff("catalog.manage");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();
  const [product, categories] = await Promise.all([loadAdminProduct(id), loadAdminCategories()]);
  if (!product) notFound();

  const notice = sp.saved
    ? { text: "Saved.", alert: false }
    : sp.partial
      ? { text: "The product was saved, but some photos or categories didn’t. Please check them and save again.", alert: true }
      : sp.needsPhoto
        ? { text: "Add at least one photo before making this product live.", alert: true }
        : sp.statusError
          ? { text: "Couldn’t change the status. Check the price and try again.", alert: true }
          : null;

  return (
    <div className="max-w-5xl">
      <Link href="/admin/products" className="eyebrow link-quiet text-[10px]">← Products</Link>
      <h1 className="mt-4 font-serif text-4xl font-light">{product.name}</h1>
      <p className="mt-2 text-sm text-ink-faint">/p/{product.slug} · {STATUS_LABEL[product.status]}</p>
      {notice && (
        <p role={notice.alert ? "alert" : "status"}
          className={`mt-6 border px-4 py-3 text-sm ${notice.alert ? "border-red-700/40 text-red-700 dark:text-red-400" : "border-line"}`}>
          {notice.text}
        </p>
      )}
      <div className="mt-10">
        <ProductForm
          key={product.images.map((i) => i.id).join()}
          initial={{
            id: product.id, name: product.name, slug: product.slug, brand: product.brand ?? "",
            shortDescription: product.shortDescription ?? "", description: product.description ?? "",
            primaryCategoryId: product.primaryCategoryId, extraCategoryIds: product.extraCategoryIds,
            priceMode: product.priceMode, price: toRupees(product.pricePaise), compareAtPrice: toRupees(product.compareAtPricePaise),
            availability: product.availability, status: product.status, isFeatured: product.isFeatured,
            photos: product.images.map((i) => ({ uid: i.id, id: i.id, url: `${storageImageBase(i.path)}-600.webp`, alt: i.alt })),
          }}
          categories={categories.map((c) => ({ id: c.id, label: `${"— ".repeat(c.depth)}${c.name}`, depth: c.depth, active: c.status === "active" }))}
        />
      </div>
      <div className="mt-16 border-t border-line pt-8">
        <p className="eyebrow mb-3">Danger zone</p>
        <p className="mb-5 max-w-lg text-sm text-ink-soft">
          Deleting removes the product and its photos for good. To stop selling it but keep the details, set Status to Archived.
        </p>
        <DeleteProductForm id={product.id} name={product.name} />
      </div>
    </div>
  );
}
