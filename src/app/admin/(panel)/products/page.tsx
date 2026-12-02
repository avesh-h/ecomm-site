import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { loadAdminCategories, subtreeIds } from "@/lib/admin/categories";
import { PRODUCT_STATUSES, STATUS_LABEL, type ProductStatus } from "@/lib/admin/product-options";
import { PAGE_SIZE, loadAdminProducts } from "@/lib/admin/products";
import { requireStaff } from "@/lib/auth/staff";
import { formatPaise } from "@/lib/format";
import { formatIst } from "@/lib/admin/time";
import { storageImageBase } from "@/lib/images/storage";
import { setProductStatus } from "./actions";

export const metadata: Metadata = { title: "Products" };

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

export default async function ProductsPage({ searchParams }: PageProps<"/admin/products">) {
  await requireStaff("catalog.manage");
  const sp = await searchParams;
  const q = one(sp.q)?.trim().slice(0, 100) || undefined;
  const status = PRODUCT_STATUSES.find((s) => s === one(sp.status));
  const categoryId = one(sp.category);
  const page = Math.max(1, Number.parseInt(one(sp.page) ?? "1", 10) || 1);

  const categories = await loadAdminCategories();
  const category = categories.find((c) => c.id === categoryId);
  const { rows, total } = await loadAdminProducts({
    q, status, page,
    categoryIds: category ? [...subtreeIds(category.id, categories)] : undefined,
  });

  const filtered = Boolean(q || status || category);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (extra: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, status, category: category?.id, page, ...extra })) {
      if (v !== undefined && v !== "" && !(k === "page" && v === 1)) p.set(k, String(v));
    }
    const s = p.toString();
    return s ? `/admin/products?${s}` : "/admin/products";
  };
  const here = qs({});
  const notice = sp.deleted ? "Product deleted." : null;

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="eyebrow">Catalogue</p>
          <h1 className="mt-3 font-serif text-4xl font-light lg:text-5xl">Products</h1>
        </div>
        {categories.length > 0 && <Link href="/admin/products/new" className="btn btn-solid">Add product</Link>}
      </div>

      {notice && <p role="status" className="mt-8 border border-line px-4 py-3 text-sm">{notice}</p>}

      {categories.length === 0 ? (
        <div className="mt-12 border border-line p-8">
          <p className="font-serif text-2xl font-light">Add a category first.</p>
          <p className="mt-2 text-sm text-ink-soft">Every product lives in a category.</p>
          <Link href="/admin/categories/new" className="btn btn-ghost mt-6">Add category</Link>
        </div>
      ) : (
        <>
          <form className="mt-10 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]" role="search">
            <label className="sr-only" htmlFor="q">Search products</label>
            <input id="q" name="q" defaultValue={q} placeholder="Search by name"
              className="h-11 w-full border border-line bg-transparent px-4 text-[15px] outline-none focus:border-ink" />
            <label className="sr-only" htmlFor="status">Status</label>
            <select id="status" name="status" defaultValue={status ?? ""}
              className="h-11 border border-line bg-transparent px-3 text-sm outline-none focus:border-ink">
              <option value="">All statuses</option>
              {PRODUCT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
            <label className="sr-only" htmlFor="category">Category</label>
            <select id="category" name="category" defaultValue={category?.id ?? ""}
              className="h-11 max-w-full border border-line bg-transparent px-3 text-sm outline-none focus:border-ink sm:max-w-56">
              <option value="">All categories</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{`${"— ".repeat(c.depth)}${c.name}`}</option>)}
            </select>
            <button type="submit" className="btn btn-ghost min-h-11 px-5 text-[11px]">Filter</button>
          </form>

          {rows.length === 0 ? (
            <div className="mt-10 border border-line p-8">
              {filtered ? (
                <>
                  <p className="font-serif text-2xl font-light">No products match.</p>
                  <Link href="/admin/products" className="link-quiet mt-3 inline-block text-sm">Clear filters</Link>
                </>
              ) : (
                <>
                  <p className="font-serif text-2xl font-light">No products yet.</p>
                  <p className="mt-2 text-sm text-ink-soft">Add your first product: a name, a category, a price and a photo is enough.</p>
                </>
              )}
            </div>
          ) : (
            <ul className="mt-8 divide-y divide-line border-y border-line">
              {rows.map((p) => (
                <li key={p.id} className="flex items-center gap-4 py-3">
                  <div className="relative aspect-[4/5] w-12 shrink-0 overflow-hidden bg-paper-deep">
                    {p.coverPath && <Image src={storageImageBase(p.coverPath)} alt="" fill sizes="48px" className="object-cover" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/products/${p.id}`} className="link-quiet font-serif text-lg">{p.name}</Link>
                    <p className="truncate text-xs text-ink-faint">
                      {p.categoryName ?? "—"} · {priceText(p.priceMode, p.pricePaise)}
                      {p.variantCount > 0 && ` · ${p.variantCount} variant${p.variantCount === 1 ? "" : "s"}`}
                      {p.stockQty !== null && (
                        <span className={p.stockQty === 0 ? "text-red-700 dark:text-red-400" : p.stockQty <= 3 ? "text-ink" : ""}>
                          {" "}· {p.stockQty === 0 ? "Out of stock" : `${p.stockQty} in stock`}
                        </span>
                      )}
                      {p.isFeatured ? " · Featured" : ""}
                    </p>
                  </div>
                  <StatusBadge status={p.status} scheduledFor={p.scheduled ? p.publishAt : null} />
                  <form action={setProductStatus} className="shrink-0">
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="status" value={p.status === "active" ? "inactive" : "active"} />
                    <input type="hidden" name="back" value={here} />
                    <button type="submit" className="eyebrow link-quiet min-h-9 w-16 cursor-pointer text-right text-[10px]"
                      aria-label={`${p.status === "active" ? "Hide" : "Make live"}: ${p.name}`}>
                      {p.status === "active" ? "Hide" : "Go live"}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-ink-faint">
            <p>{total} product{total === 1 ? "" : "s"}{filtered ? " found" : ""}</p>
            {pages > 1 && (
              <nav aria-label="Pages" className="flex items-center gap-4">
                {page > 1 ? <Link href={qs({ page: page - 1 })} className="link-quiet">← Previous</Link> : <span className="opacity-30">← Previous</span>}
                <span>Page {page} of {pages}</span>
                {page < pages ? <Link href={qs({ page: page + 1 })} className="link-quiet">Next →</Link> : <span className="opacity-30">Next →</span>}
              </nav>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function priceText(mode: string, paise: number | null) {
  if (mode === "on_request") return "Price on request";
  if (mode === "hidden") return "Price hidden";
  return paise === null ? "No price" : formatPaise(paise);
}

function StatusBadge({ status, scheduledFor }: { status: ProductStatus; scheduledFor: string | null }) {
  if (scheduledFor) {
    return (
      <span className="eyebrow hidden shrink-0 border border-ink/40 px-2 py-1 text-[9px] sm:inline" title="Goes live automatically">
        Live {formatIst(scheduledFor)}
      </span>
    );
  }
  return (
    <span className={`eyebrow hidden shrink-0 px-2 py-1 text-[9px] sm:inline ${status === "active" ? "bg-paper-deep text-ink" : "border border-line text-ink-faint"}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}
