import Link from "next/link";
import { categoryPageHref, pageList } from "@/lib/catalog/pagination";

/**
 * Numbered pages under a category grid (D38). Plain links (no JavaScript), so Google can follow
 * every page and the browser's back button returns to the same page and scroll spot.
 */
export function Pagination({ path, page, last, label }: { path: string; page: number; last: number; label: string }) {
  if (last <= 1) return null;
  const href = (n: number) => categoryPageHref(path, n);
  const step = "btn btn-ghost min-h-11 px-4 sm:px-6";

  return (
    <nav aria-label={`${label} pages`} className="mt-20 flex items-center justify-between gap-4 border-t border-line pt-8">
      {page > 1 ? (
        <Link href={href(page - 1)} rel="prev" className={step}>
          <span aria-hidden>←</span> <span className="hidden sm:inline">Previous</span>
          <span className="sr-only sm:hidden">Previous page</span>
        </Link>
      ) : (
        <span className="w-11 sm:w-36" aria-hidden />
      )}

      {/* Phones: a simple "Page 2 of 9". Wider screens: the page numbers. */}
      <p className="eyebrow sm:hidden">
        Page {page} of {last}
      </p>
      <ol className="hidden items-center gap-1 sm:flex">
        {pageList(page, last).map((n, i) =>
          n === "…" ? (
            <li key={`gap-${i}`} aria-hidden className="eyebrow w-8 text-center">
              …
            </li>
          ) : (
            <li key={n}>
              <Link
                href={href(n)}
                aria-current={n === page ? "page" : undefined}
                aria-label={`Page ${n}`}
                className={`flex size-11 items-center justify-center text-sm tabular-nums transition-colors duration-500 ${
                  n === page ? "border border-ink" : "text-ink-soft hover:text-ink"
                }`}
              >
                {n}
              </Link>
            </li>
          ),
        )}
      </ol>

      {page < last ? (
        <Link href={href(page + 1)} rel="next" className={step}>
          <span className="hidden sm:inline">Next</span>
          <span className="sr-only sm:hidden">Next page</span> <span aria-hidden>→</span>
        </Link>
      ) : (
        <span className="w-11 sm:w-36" aria-hidden />
      )}
    </nav>
  );
}
