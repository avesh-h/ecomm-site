"use client";

/* eslint-disable @next/next/no-img-element -- small admin thumbnails straight from Storage */
import { useMemo, useState } from "react";
import type { PickerCategory, PickerProduct } from "@/lib/admin/home";
import { MAX_PICKED } from "@/lib/home/schema";

const STATUS_NOTE: Record<string, string> = { draft: "Draft — not on the website", archived: "Archived — not on the website" };

function moveItem<T>(list: T[], from: number, to: number) {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}

function RowButtons({ i, n, name, onMove, onRemove }: { i: number; n: number; name: string; onMove: (to: number) => void; onRemove: () => void }) {
  return (
    <div className="flex shrink-0 items-center">
      <button type="button" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => onMove(i - 1)}
        className="inline-flex size-10 items-center justify-center text-ink-soft hover:text-ink disabled:opacity-25">↑</button>
      <button type="button" aria-label={`Move ${name} down`} disabled={i === n - 1} onClick={() => onMove(i + 1)}
        className="inline-flex size-10 items-center justify-center text-ink-soft hover:text-ink disabled:opacity-25">↓</button>
      <button type="button" aria-label={`Remove ${name}`} onClick={onRemove}
        className="inline-flex size-10 items-center justify-center text-ink-soft hover:text-red-700">✕</button>
    </div>
  );
}

/** Hand-pick products in order: search → Add; reorder with ↑ ↓; remove with ✕. */
export function ProductPicker({ products, initial, error }: { products: PickerProduct[]; initial: string[]; error?: string[] }) {
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const [picked, setPicked] = useState(() => initial.filter((id) => byId.has(id)));
  const [q, setQ] = useState("");
  const full = picked.length >= MAX_PICKED;
  const matches = q.trim()
    ? products.filter((p) => !picked.includes(p.id) && p.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8)
    : [];

  return (
    <div>
      <p className="eyebrow mb-2">Products, in this order ({picked.length}/{MAX_PICKED})</p>
      {picked.map((id) => <input key={id} type="hidden" name="productIds" value={id} />)}
      {picked.length > 0 ? (
        <ol className="divide-y divide-line border-y border-line" data-testid="picked-products">
          {picked.map((id, i) => {
            const p = byId.get(id)!;
            return (
              <li key={id} className="flex items-center gap-3 py-2">
                <span className="w-5 text-right text-xs text-ink-faint">{i + 1}</span>
                <span className="relative aspect-[4/5] w-9 shrink-0 overflow-hidden bg-paper-deep">
                  {p.thumb && <img src={p.thumb} alt="" className="absolute inset-0 size-full object-cover" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{p.name}</span>
                  {STATUS_NOTE[p.status] && <span className="block text-xs text-ink-faint">{STATUS_NOTE[p.status]}</span>}
                </span>
                <RowButtons i={i} n={picked.length} name={p.name}
                  onMove={(to) => setPicked((l) => moveItem(l, i, to))}
                  onRemove={() => setPicked((l) => l.filter((x) => x !== id))} />
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="border border-dashed border-line px-4 py-5 text-sm text-ink-soft">No products yet. Search below and add some.</p>
      )}
      {error && <p className="mt-2 text-xs text-red-700 dark:text-red-400">{error[0]}</p>}

      <div className="relative mt-4">
        <label htmlFor="product-search" className="sr-only">Search products to add</label>
        <input id="product-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} disabled={full}
          placeholder={full ? `Up to ${MAX_PICKED} products` : "Search products to add…"} autoComplete="off"
          onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
          className="h-12 w-full border border-line bg-transparent px-4 text-[15px] outline-none focus:border-ink disabled:opacity-50" />
        {matches.length > 0 && (
          <ul className="mt-1 divide-y divide-line border border-line" aria-label="Matching products">
            {matches.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => { setPicked((l) => [...l, p.id]); setQ(""); }}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-paper-deep/60">
                  <span className="relative aspect-[4/5] w-8 shrink-0 overflow-hidden bg-paper-deep">
                    {p.thumb && <img src={p.thumb} alt="" className="absolute inset-0 size-full object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{p.name}</span>
                  <span className="eyebrow text-[10px]">+ Add</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {q.trim() && matches.length === 0 && <p className="mt-2 text-xs text-ink-faint">No other products match “{q.trim()}”.</p>}
      </div>
      <p className="mt-2 text-xs text-ink-faint">Products that are hidden or not live never show on the website, even if picked.</p>
    </div>
  );
}

/** Pick categories in order (for a Categories section set to "picked"). */
export function CategoryPicker({ categories, initial, error }: { categories: PickerCategory[]; initial: string[]; error?: string[] }) {
  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const [picked, setPicked] = useState(() => initial.filter((id) => byId.has(id)));
  const available = categories.filter((c) => !picked.includes(c.id));

  return (
    <div>
      <p className="eyebrow mb-2">Categories, in this order</p>
      {picked.map((id) => <input key={id} type="hidden" name="categoryIds" value={id} />)}
      {picked.length > 0 ? (
        <ol className="divide-y divide-line border-y border-line">
          {picked.map((id, i) => {
            const c = byId.get(id)!;
            return (
              <li key={id} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{c.name}</span>
                  <span className="block text-xs text-ink-faint">/{c.path}{c.status !== "active" ? " · hidden on the website" : ""}</span>
                </span>
                <RowButtons i={i} n={picked.length} name={c.name}
                  onMove={(to) => setPicked((l) => moveItem(l, i, to))}
                  onRemove={() => setPicked((l) => l.filter((x) => x !== id))} />
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="border border-dashed border-line px-4 py-5 text-sm text-ink-soft">No categories picked yet.</p>
      )}
      {error && <p className="mt-2 text-xs text-red-700 dark:text-red-400">{error[0]}</p>}
      {picked.length < MAX_PICKED && (
        <div className="mt-4">
          <label htmlFor="add-category" className="sr-only">Add a category</label>
          <select id="add-category" value="" onChange={(e) => { const v = e.target.value; if (v) setPicked((l) => [...l, v]); }}
            className="h-12 w-full border border-line bg-transparent px-4 text-[15px] outline-none focus:border-ink">
            <option value="">+ Add a category…</option>
            {available.map((c) => <option key={c.id} value={c.id}>{"— ".repeat(c.depth)}{c.name}</option>)}
          </select>
        </div>
      )}
    </div>
  );
}
