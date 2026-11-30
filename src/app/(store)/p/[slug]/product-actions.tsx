"use client";

import { useMemo, useState } from "react";
import type { Availability, PriceMode, ProductVariant } from "@/lib/catalog";
import { availabilityLabel, formatPaise } from "@/lib/format";

/**
 * Variant selection + the inquiry button. Variants may have any option axes
 * (Colour, Size, Width…). The WhatsApp inquiry flow itself is wired up in Phase 3.
 */
export function ProductActions({
  priceMode,
  basePricePaise,
  baseAvailability,
  variants,
}: {
  priceMode: PriceMode;
  basePricePaise: number | null;
  baseAvailability: Availability;
  variants: ProductVariant[];
}) {
  const axes = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const v of variants)
      for (const [k, val] of Object.entries(v.options)) {
        const list = map.get(k) ?? [];
        if (!list.includes(val)) list.push(val);
        map.set(k, list);
      }
    return [...map.entries()];
  }, [variants]);

  const [selected, setSelected] = useState<Record<string, string>>(() =>
    Object.fromEntries(axes.map(([k, vals]) => [k, vals[0]])),
  );
  const [notice, setNotice] = useState(false);

  const variant = variants.find((v) => axes.every(([k]) => v.options[k] === selected[k]));
  const isAvailable = (axis: string, value: string) =>
    variants.some(
      (v) => v.options[axis] === value && v.availability !== "out_of_stock" &&
        axes.every(([k]) => k === axis || v.options[k] === selected[k]),
    );

  const price = priceMode === "show" ? (variant?.pricePaise ?? basePricePaise) : null;
  const availability = variant?.availability ?? baseAvailability;
  const unavailable = availability === "out_of_stock";

  return (
    <div className="space-y-8">
      <p className="font-serif text-3xl font-light" aria-live="polite">
        {priceMode === "show" && price !== null && formatPaise(price)}
        {priceMode === "on_request" && "Price on request"}
        {priceMode === "hidden" && "Ask us for the price"}
      </p>

      {axes.map(([axis, values]) => (
        <fieldset key={axis}>
          <legend className="eyebrow mb-3">
            {axis} <span className="ml-2 normal-case tracking-normal text-ink">{selected[axis]}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {values.map((value) => {
              const active = selected[axis] === value;
              const ok = isAvailable(axis, value);
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelected((s) => ({ ...s, [axis]: value }))}
                  className={`min-h-11 min-w-11 border px-4 text-sm transition-colors duration-700 ${
                    active ? "border-ink bg-ink text-paper" : "border-line hover:border-ink"
                  } ${ok ? "" : "text-ink-faint line-through"}`}
                >
                  {value}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}

      <p className="flex items-center gap-2.5 text-sm text-ink-soft">
        <span
          aria-hidden
          className={`inline-block size-1.5 rounded-full ${unavailable ? "bg-ink-faint" : "bg-accent"}`}
        />
        {availabilityLabel[availability]}
      </p>

      <div className="space-y-3">
        <button type="button" className="btn btn-solid w-full" onClick={() => setNotice(true)}>
          {unavailable ? "Ask when it’s back" : "Inquire on WhatsApp"}
        </button>
        <p className="text-center text-xs text-ink-faint" aria-live="polite">
          {notice ? "Demo preview — WhatsApp inquiries are switched on in the next phase." : "Bas ek message — we usually reply within the hour."}
        </p>
      </div>
    </div>
  );
}
