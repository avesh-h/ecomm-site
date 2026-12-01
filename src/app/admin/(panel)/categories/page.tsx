import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { loadAdminCategories } from "@/lib/admin/categories";
import { requireStaff } from "@/lib/auth/staff";
import { storageImageBase } from "@/lib/images/storage";
import { moveCategory, toggleCategoryStatus } from "./actions";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage({ searchParams }: PageProps<"/admin/categories">) {
  await requireStaff("catalog.manage");
  const [categories, sp] = await Promise.all([loadAdminCategories(), searchParams]);

  const notice = sp.deleted ? "Category deleted." : sp.saved ? "Saved." : null;
  const siblingsOf = (parentId: string | null) => categories.filter((c) => c.parentId === parentId);

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="eyebrow">Catalogue</p>
          <h1 className="mt-3 font-serif text-4xl font-light lg:text-5xl">Categories</h1>
        </div>
        <Link href="/admin/categories/new" className="btn btn-solid">Add category</Link>
      </div>

      {notice && <p role="status" className="mt-8 border border-line px-4 py-3 text-sm">{notice}</p>}

      {categories.length === 0 ? (
        <div className="mt-12 border border-line p-8">
          <p className="font-serif text-2xl font-light">No categories yet.</p>
          <p className="mt-2 text-sm text-ink-soft">Start with a top-level category such as “Fashion” or “Home Decor”.</p>
        </div>
      ) : (
        <ul className="mt-10 divide-y divide-line border-y border-line">
          {categories.map((c) => {
            const sibs = siblingsOf(c.parentId);
            const index = sibs.findIndex((s) => s.id === c.id);
            return (
              <li
                key={c.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 pl-[calc(var(--d)*14px)] sm:flex-nowrap sm:pl-[calc(var(--d)*28px)]"
                style={{ "--d": c.depth } as React.CSSProperties}
              >
                {c.depth > 0 && <span aria-hidden className="-ml-3 text-ink-faint">└</span>}
                <div className="relative aspect-[4/5] w-10 shrink-0 overflow-hidden bg-paper-deep">
                  {c.imagePath && (
                    <Image src={storageImageBase(c.imagePath)} alt="" fill sizes="40px" className="object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <Link href={`/admin/categories/${c.id}`} className="link-quiet font-serif text-lg">{c.name}</Link>
                  <p className="truncate text-xs text-ink-faint">
                    /c/{c.path} · {c.productCount} product{c.productCount === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="flex w-full items-center justify-end gap-1 sm:contents">
                <span className={`eyebrow mr-auto shrink-0 px-2 py-1 text-[9px] sm:mr-0 ${c.status === "active" ? "bg-paper-deep text-ink" : "border border-line text-ink-faint"}`}>
                  {c.status === "active" ? "Active" : "Hidden"}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  {(["up", "down"] as const).map((dir) => (
                    <form key={dir} action={moveCategory}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="direction" value={dir} />
                      <button
                        type="submit"
                        disabled={dir === "up" ? index === 0 : index === sibs.length - 1}
                        aria-label={`Move ${c.name} ${dir}`}
                        className="grid size-9 place-items-center text-ink-soft transition-colors hover:text-ink disabled:opacity-25"
                      >
                        {dir === "up" ? "↑" : "↓"}
                      </button>
                    </form>
                  ))}
                  <form action={toggleCategoryStatus}>
                    <input type="hidden" name="id" value={c.id} />
                    <button type="submit" className="eyebrow link-quiet w-14 cursor-pointer text-[10px]">
                      {c.status === "active" ? "Hide" : "Show"}
                    </button>
                  </form>
                  <Link href={`/admin/categories/new?parent=${c.id}`} className="eyebrow link-quiet text-[10px]" aria-label={`Add sub-category to ${c.name}`}>
                    + Sub
                  </Link>
                </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-6 text-xs text-ink-faint">
        Hidden categories (and everything inside them) don’t appear on the website. Changing a web address keeps old links working automatically.
      </p>
    </div>
  );
}
