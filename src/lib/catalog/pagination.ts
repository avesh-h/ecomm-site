/**
 * Category pages (D38): page 1 is /c/<path>, page N is /c/<path>/page/<N>.
 * Path-based (not ?page=) so every page stays a cached static page (ISR) with its own URL for Google.
 */
export const PAGE_SIZE = 24; // fits the 2 / 3 / 4-column grid with no half rows
export const MAX_PAGE = 9999;

/** Splits the catch-all segments into the category path + page number. `null` = a broken /page/ address. */
export function parseCategoryPath(segments: string[]): { path: string; page: number } | null {
  if (segments.length >= 3 && segments.at(-2) === "page") {
    const n = segments.at(-1)!;
    if (!/^[1-9]\d{0,3}$/.test(n)) return null;
    return { path: segments.slice(0, -2).join("/"), page: Number(n) };
  }
  if (segments.at(-1) === "page") return null; // "/c/x/page" with no number
  return { path: segments.join("/"), page: 1 };
}

export function categoryPageHref(path: string, page: number) {
  return page <= 1 ? `/c/${path}` : `/c/${path}/page/${page}`;
}

export function pageCount(total: number) {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}

/** Page numbers to show, with "…" gaps: 1 … 4 5 6 … 20. */
export function pageList(current: number, last: number): (number | "…")[] {
  const keep = new Set([1, last, current - 1, current, current + 1].filter((n) => n >= 1 && n <= last));
  // Avoid a lonely "…" standing in for a single number.
  if (keep.has(3) || current === 4) keep.add(2);
  if (keep.has(last - 2) || current === last - 3) keep.add(last - 1);
  const out: (number | "…")[] = [];
  let prev = 0;
  for (const n of [...keep].toSorted((a, b) => a - b)) {
    if (n - prev > 1) out.push("…");
    out.push(n);
    prev = n;
  }
  return out;
}
