import type { Metadata } from "next";
import Link from "next/link";
import { ProductGrid } from "@/components/store/product-card";
import { getCategories, getProducts, getTopCategories } from "@/lib/catalog";
import { searchProducts } from "@/lib/catalog/search";

// Search results are personal to each query: never indexed by Google, never cached as a page.
export const metadata: Metadata = { title: "Search", robots: { index: false, follow: true } };

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const raw = (await searchParams).q;
  const q = (typeof raw === "string" ? raw : "").trim().slice(0, 80);
  const [products, categories, top] = await Promise.all([getProducts(), getCategories(), getTopCategories()]);
  const results = q ? searchProducts(q, products, categories) : [];

  return (
    <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-2xl pb-12 pt-10 lg:pb-16 lg:pt-16">
        <h1 className="sr-only">Search</h1>
        <form role="search" action="/search" className="flex items-center gap-3 border-b border-ink pb-2">
          <label htmlFor="q" className="sr-only">Search products</label>
          <input
            id="q" name="q" type="search" defaultValue={q} autoFocus={!q} enterKeyHint="search" autoComplete="off"
            placeholder="Search — lace, kurta, vase…"
            className="h-12 min-w-0 flex-1 bg-transparent font-serif text-2xl font-light outline-none placeholder:text-ink-faint sm:text-3xl"
          />
          <button type="submit" className="btn btn-solid min-h-11 shrink-0 px-5">Search</button>
        </form>
        {q && (
          <p className="eyebrow mt-6" aria-live="polite">
            {results.length} {results.length === 1 ? "result" : "results"} for “{q}”
          </p>
        )}
      </div>

      {q && results.length > 0 && <ProductGrid products={results} priorityCount={2} />}

      {(!q || results.length === 0) && (
        <div className="mx-auto max-w-2xl">
          {q && <p className="mb-8 font-serif text-2xl font-light text-ink-soft">Nothing matched. Try a simpler word, or browse:</p>}
          <ul className="flex flex-wrap gap-3">
            {top.map((c) => (
              <li key={c.id}><Link href={`/c/${c.path}`} className="btn btn-ghost min-h-11 px-5">{c.name}</Link></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
