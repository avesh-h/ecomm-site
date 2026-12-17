import Link from "next/link";
import { SubmitButton } from "@/components/admin/submit-button";
import { loadMarginPreview, type MarginChange } from "@/lib/admin/category-pricing";
import { STATUS_LABEL } from "@/lib/admin/product-options";
import { categoryMargin, marginPercent, toMarginText, type CategoryMargin } from "@/lib/admin/pricing";
import { formatPaise } from "@/lib/format";
import { applyCategoryMargin } from "../margin-actions";

/*
 * 🔒 Category margin (D42). Shown only to roles with "sourcing.view".
 * Step 1: type a margin → "Preview new prices" (a plain GET, nothing is saved).
 * Step 2: the preview lists every product it touches → "Apply" saves it all in one go.
 */

const price = (p: number | null) => (p === null ? "—" : formatPaise(p));

export async function MarginPanel({
  categoryId, margins, requested,
}: {
  categoryId: string;
  margins: CategoryMargin[];
  /** ?margin= from the address: undefined = no preview asked for. */
  requested: string | undefined;
}) {
  const self = margins.find((c) => c.id === categoryId)!;
  const parent = self.parentId ? categoryMargin(self.parentId, margins) : null;
  const effective = categoryMargin(categoryId, margins);

  // Sub-categories (any depth) that have their own margin: a change here doesn't reach them.
  const below = new Set([categoryId]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const c of margins) if (c.parentId && below.has(c.parentId) && !below.has(c.id)) { below.add(c.id); grew = true; }
  }
  const ownBelow = margins.filter((c) => c.id !== categoryId && below.has(c.id) && c.margin !== null);

  const parsed = requested === undefined ? null : marginPercent.safeParse(requested);
  const wanted = parsed?.success ? parsed.data : null;
  // Out of step = products that follow this margin but aren't at it yet (e.g. new imports, moved categories).
  const current = await loadMarginPreview(categoryId, self.margin);
  const outOfStep = current.changes.filter((c) => c.kind === "change").length;
  const preview = parsed?.success ? await loadMarginPreview(categoryId, wanted) : null;

  return (
    <section id="margin" className="mt-16 scroll-mt-24 border-t border-line pt-8">
      <p className="eyebrow mb-3">Margin 🔒</p>
      <p className="max-w-xl text-sm text-ink-soft">
        {self.margin !== null
          ? <>This category adds <strong className="text-ink">{toMarginText(self.margin)}%</strong> on top of the source price.</>
          : parent
            ? <>No margin of its own: uses <strong className="text-ink">{toMarginText(parent.margin)}%</strong> from {parent.from}.</>
            : <>No margin set here or above. Products keep the prices they have.</>}
        {" "}Products that follow their category get this margin. Products with their own margin, or a price typed by hand, are never changed.
      </p>
      {ownBelow.length > 0 && (
        <p className="mt-2 max-w-xl text-xs text-ink-faint">
          Not affected (own margin): {ownBelow.map((c) => `${c.name} ${toMarginText(c.margin)}%`).join(", ")}.
        </p>
      )}
      {effective && outOfStep > 0 && !preview && (
        <p className="mt-4 max-w-xl border border-line px-4 py-3 text-sm">
          {outOfStep} product{outOfStep === 1 ? " isn’t" : "s aren’t"} at {toMarginText(effective.margin)}% yet.{" "}
          <Link href={`?margin=${self.margin === null ? "" : toMarginText(self.margin)}#margin`} className="link-quiet underline">Review and fix</Link>
        </p>
      )}

      <form action="#margin" className="mt-6 flex max-w-xl flex-wrap items-end gap-3">
        <div className="min-w-40 flex-1">
          <label htmlFor="f-margin" className="eyebrow mb-2 block">New margin (%)</label>
          <input id="f-margin" name="margin" inputMode="decimal" defaultValue={requested ?? toMarginText(self.margin)}
            placeholder={parent ? `Empty = ${toMarginText(parent.margin)}% from ${parent.from}` : "e.g. 20"}
            aria-invalid={parsed && !parsed.success ? true : undefined}
            className="h-12 w-full border border-line bg-transparent px-4 text-[15px] outline-none transition-colors duration-500 focus:border-ink aria-[invalid]:border-red-700" />
        </div>
        <button type="submit" className="btn">Preview new prices</button>
      </form>
      {parsed && !parsed.success && <p className="mt-2 text-xs text-red-700 dark:text-red-400">{parsed.error.issues[0].message}</p>}
      {!parsed && <p className="mt-2 text-xs text-ink-faint">Nothing is saved until you check the preview and press Apply. Leave empty to use the parent category’s margin.</p>}

      {preview && <Preview categoryId={categoryId} wanted={wanted} parent={parent} {...preview} />}
    </section>
  );
}

function Preview({
  categoryId, wanted, parent, changes, fingerprint,
}: {
  categoryId: string;
  wanted: number | null;
  parent: { margin: number; from: string } | null;
  changes: MarginChange[];
  fingerprint: string;
}) {
  const of = (k: MarginChange["kind"]) => changes.filter((c) => c.kind === k);
  const change = of("change");
  const label = wanted !== null ? `${toMarginText(wanted)}%` : parent ? `${toMarginText(parent.margin)}% (from ${parent.from})` : "no margin";
  const skipped: [string, MarginChange[]][] = [
    ["Own margin, not changed", of("own")],
    ["Price typed by hand (no source price), not changed", of("no_source")],
    ["Would become ₹0, skipped", of("too_low")],
    ["No margin to follow, price kept", of("no_margin")],
  ];

  return (
    <div className="mt-8 border border-line p-5 sm:p-6">
      <p className="font-serif text-2xl font-light">Preview: {label}</p>
      <p className="mt-2 text-sm text-ink-soft">
        {change.length} price{change.length === 1 ? "" : "s"} will change · {of("same").length} already right
        {skipped.map(([t, rows]) => (rows.length ? ` · ${rows.length} ${t.split(",")[0].toLowerCase()}` : "")).join("")}
      </p>

      {change.length > 0 && (
        <div className="mt-5 max-h-[28rem] overflow-auto border-y border-line">
          <table className="w-full text-left text-sm">
            <thead className="eyebrow sticky top-0 bg-paper text-[10px]">
              <tr><th className="py-2 pr-3 font-normal">Product</th><th className="py-2 pr-3 font-normal">Price now</th><th className="py-2 font-normal">New price</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {change.map((c) => (
                <tr key={c.productId}>
                  <td className="py-2 pr-3">
                    <Link href={`/admin/products/${c.productId}`} className="link-quiet">{c.productName}</Link>
                    <span className="block text-xs text-ink-faint">
                      {[c.categoryName, c.productStatus !== "active" && STATUS_LABEL[c.productStatus],
                        c.clearsWas && "“was” price removed",
                        c.variantPrices > 0 && `${c.variantPrices} variant price${c.variantPrices === 1 ? "" : "s"} stay as they are`,
                      ].filter(Boolean).join(" · ")}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-ink-soft tabular-nums">{price(c.oldPricePaise)}</td>
                  <td className="py-2 tabular-nums">{price(c.newPricePaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {skipped.map(([title, rows]) => rows.length > 0 && (
        <details key={title} className="mt-4 text-sm">
          <summary className="cursor-pointer text-ink-soft">{title} ({rows.length})</summary>
          <ul className="mt-2 space-y-1 pl-4">
            {rows.map((c) => (
              <li key={c.productId}>
                <Link href={`/admin/products/${c.productId}`} className="link-quiet">{c.productName}</Link>
                <span className="text-ink-faint"> · {price(c.oldPricePaise)}</span>
              </li>
            ))}
          </ul>
        </details>
      ))}

      <form action={applyCategoryMargin} className="mt-6 flex flex-wrap items-center gap-4">
        <input type="hidden" name="id" value={categoryId} />
        <input type="hidden" name="margin" value={wanted === null ? "" : String(wanted)} />
        <input type="hidden" name="fingerprint" value={fingerprint} />
        <SubmitButton className="btn btn-solid" pendingText="Applying…">
          {change.length ? `Apply: change ${change.length} price${change.length === 1 ? "" : "s"}` : "Save margin"}
        </SubmitButton>
        <Link href={`/admin/categories/${categoryId}`} className="eyebrow link-quiet text-[10px]">Cancel</Link>
      </form>
    </div>
  );
}
