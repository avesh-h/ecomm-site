"use client";

import { useEffect, useMemo, useState } from "react";
import { AVAILABILITIES, type Availability } from "@/lib/admin/product-options";
import {
  MAX_AXES, MAX_COMBOS, MAX_VALUES, combinations, optionsKey, optionsLabel,
  type VariantAxis, type VariantRowInput,
} from "@/lib/admin/variants";
import { availabilityLabel } from "@/lib/format";

type AxisDraft = { name: string; valuesText: string };

const parseValues = (text: string) =>
  [...new Set(text.split(",").map((v) => v.trim().slice(0, 40)).filter(Boolean))].slice(0, MAX_VALUES);

const input =
  "h-10 w-full border border-line bg-transparent px-3 text-sm outline-none transition-colors duration-500 focus:border-ink";

/**
 * Optional variants: up to 3 options (Colour, Size, Width…) → one row per combination with
 * its own price (empty = product price), availability, stock and an on/off switch.
 * The result is sent with the product form as JSON in the hidden "variants" field.
 */
export function VariantsEditor({
  initialAxes,
  initialRows,
  trackStock,
  basePrice,
  error,
  onCountChange,
}: {
  initialAxes: VariantAxis[];
  initialRows: VariantRowInput[];
  trackStock: boolean;
  basePrice: string;
  error?: string;
  onCountChange?: (combinations: number) => void;
}) {
  const [axes, setAxes] = useState<AxisDraft[]>(initialAxes.map((a) => ({ name: a.name, valuesText: a.values.join(", ") })));
  const [rows, setRows] = useState(() => new Map(initialRows.map((r) => [optionsKey(r.options), r])));

  const cleanAxes: VariantAxis[] = useMemo(
    () => axes.map((a) => ({ name: a.name.trim().slice(0, 40), values: parseValues(a.valuesText) })).filter((a) => a.name && a.values.length),
    [axes],
  );
  const combos = useMemo(() => combinations(cleanAxes), [cleanAxes]);
  const tooMany = combos.length > MAX_COMBOS;
  useEffect(() => onCountChange?.(combos.length), [combos.length, onCountChange]);

  const rowFor = (options: Record<string, string>): VariantRowInput =>
    rows.get(optionsKey(options)) ?? { options, price: "", availability: "in_stock", stock: "", active: true };
  const updateRow = (options: Record<string, string>, patch: Partial<VariantRowInput>) =>
    setRows((m) => new Map(m).set(optionsKey(options), { ...rowFor(options), ...patch, options }));

  const payload = JSON.stringify({ axes: cleanAxes, rows: tooMany ? [] : combos.map((o) => ({ ...rowFor(o), options: o })) });

  return (
    <fieldset className="space-y-5 border-t border-line pt-7">
      <legend className="eyebrow mb-2">Variants (optional)</legend>
      <input type="hidden" name="variants" value={payload} />
      <p className="text-xs text-ink-faint">
        For products that come in options, like colours or sizes. Each combination can have its own price and stock.
      </p>

      {axes.map((a, i) => (
        <div key={i} className="grid gap-3 sm:grid-cols-[160px_1fr_auto] sm:items-end">
          <label className="block">
            <span className="eyebrow mb-2 block text-[10px]">Option {i + 1}</span>
            <input className={input} value={a.name} placeholder={i === 0 ? "Colour" : i === 1 ? "Size" : "Width"} maxLength={40}
              aria-label={`Option ${i + 1} name`}
              onChange={(e) => setAxes(axes.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
          </label>
          <label className="block">
            <span className="eyebrow mb-2 block text-[10px]">Values, separated by commas</span>
            <input className={input} value={a.valuesText} placeholder={i === 0 ? "Ivory, Sage, Rose" : "S, M, L, XL"}
              aria-label={`Option ${i + 1} values`}
              onChange={(e) => setAxes(axes.map((x, j) => (j === i ? { ...x, valuesText: e.target.value } : x)))} />
          </label>
          <button type="button" className="eyebrow link-quiet min-h-10 cursor-pointer text-[10px]"
            onClick={() => setAxes(axes.filter((_, j) => j !== i))} aria-label={`Remove option ${i + 1}`}>
            Remove
          </button>
        </div>
      ))}

      {axes.length < MAX_AXES && (
        <button type="button" className="btn btn-ghost min-h-10 px-4 text-[11px]"
          onClick={() => setAxes([...axes, { name: "", valuesText: "" }])}>
          {axes.length ? "Add another option" : "Add options like colour or size"}
        </button>
      )}

      {tooMany && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-400">
          That makes {combos.length} combinations. Keep it to {MAX_COMBOS} or fewer.
        </p>
      )}

      {!tooMany && combos.length > 0 && (
        <div className="border border-line">
          <div className="hidden grid-cols-[1fr_110px_150px_80px_56px] gap-3 border-b border-line px-3 py-2 sm:grid">
            {["Variant", "Price ₹", "Availability", "Stock", "Sell"].map((h) => (
              <span key={h} className={`eyebrow text-[9px] ${h === "Stock" && !trackStock ? "invisible" : ""}`}>{h}</span>
            ))}
          </div>
          <ul className="divide-y divide-line">
            {combos.map((o) => {
              const r = rowFor(o);
              const label = optionsLabel(cleanAxes, o);
              return (
                <li key={optionsKey(o)} className={`grid grid-cols-2 gap-3 px-3 py-3 sm:grid-cols-[1fr_110px_150px_80px_56px] sm:items-center ${r.active ? "" : "opacity-50"}`}>
                  <span className="col-span-2 text-sm sm:col-span-1">{label}</span>
                  <input className={input} inputMode="decimal" value={r.price} placeholder={basePrice || "Same"}
                    aria-label={`Price for ${label}`} onChange={(e) => updateRow(o, { price: e.target.value })} />
                  <select className={input} value={r.availability} aria-label={`Availability for ${label}`}
                    onChange={(e) => updateRow(o, { availability: e.target.value as Availability })}>
                    {AVAILABILITIES.map((a) => <option key={a} value={a}>{availabilityLabel[a]}</option>)}
                  </select>
                  {trackStock ? (
                    <input className={input} inputMode="numeric" value={r.stock} placeholder="0"
                      aria-label={`Stock for ${label}`} onChange={(e) => updateRow(o, { stock: e.target.value.replace(/\D/g, "").slice(0, 6) })} />
                  ) : <span className="hidden sm:block" />}
                  <label className="flex min-h-10 items-center gap-2 text-xs">
                    <input type="checkbox" checked={r.active} className="size-4 accent-current"
                      aria-label={`Sell ${label}`} onChange={(e) => updateRow(o, { active: e.target.checked })} />
                    <span className="sm:sr-only">Sell</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {combos.length > 0 && (
        <p className="text-xs text-ink-faint">
          Empty price = the product price. Untick <em>Sell</em> to hide a combination you don’t offer.
          {trackStock && " With stock tracking on, a combination with 0 in stock shows as unavailable."}
        </p>
      )}
      {error && <p role="alert" className="text-xs text-red-700 dark:text-red-400">{error}</p>}
    </fieldset>
  );
}
