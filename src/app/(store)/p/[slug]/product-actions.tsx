"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const noop = () => () => {};

// The sheet's code downloads only when a visitor taps "Place order" or "Ask a question".
const InquirySheet = dynamic(() => import("./inquiry-sheet").then((m) => m.InquirySheet), { ssr: false });
import type { Availability, PriceMode, ProductVariant } from "@/lib/catalog";
import dynamic from "next/dynamic";
import { orderedAxes } from "@/lib/catalog/variant-axes";
import { PriceText } from "@/components/store/rupee";
import { availabilityLabel, formatPaise } from "@/lib/format";

/**
 * Variant selection + the two buttons (D34): "Place order" and "Ask a question". Both open the
 * same sheet; which one was pressed is saved, so the admin sees orders and inquiries apart.
 * Variants may have any option axes (Colour, Size, Width…). Sold out: only "Ask when it’s back".
 */
export function ProductActions({
  productId,
  productName,
  priceMode,
  basePricePaise,
  baseAvailability,
  variants,
}: {
  priceMode: PriceMode;
  basePricePaise: number | null;
  baseAvailability: Availability;
  variants: ProductVariant[];
  productId: string;
  productName: string;
}) {
  // Options in the order the admin entered them (e.g. Colour before Size).
  const axes = useMemo(() => orderedAxes(variants).map((a) => [a.name, a.values] as const), [variants]);

  const [selected, setSelected] = useState<Record<string, string>>(() =>
    Object.fromEntries(axes.map(([k, vals]) => [k, vals[0]])),
  );
  const [sheet, setSheet] = useState<null | "order" | "inquiry">(null);

  const variant = variants.find((v) => axes.every(([k]) => v.options[k] === selected[k]));
  const isAvailable = (axis: string, value: string) =>
    variants.some(
      (v) => v.options[axis] === value && v.availability !== "out_of_stock" &&
        axes.every(([k]) => k === axis || v.options[k] === selected[k]),
    );

  const price = priceMode === "show" ? (variant?.pricePaise ?? basePricePaise) : null;
  const availability = variant?.availability ?? baseAvailability;
  const unavailable = availability === "out_of_stock";
  const priceText =
    priceMode === "show" ? (price !== null ? formatPaise(price) : "") : priceMode === "on_request" ? "Price on request" : "Ask us for the price";
  const choice = axes.map(([k]) => selected[k]).filter(Boolean).join(" · ");

  // Phones: when the main button scrolls out of view, a slim bar with price + button stays at the bottom.
  const ctaRef = useRef<HTMLDivElement>(null);
  const [ctaVisible, setCtaVisible] = useState(true);
  useEffect(() => {
    const el = ctaRef.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => setCtaVisible(e.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const placeOrder = () => setSheet("order");
  const ask = () => setSheet("inquiry");
  // true in the browser, false while rendering on the server (portals need document.body).
  const mounted = useSyncExternalStore(noop, () => true, () => false);

  // aria-hidden + inert while the main button is on screen, so it's never read or tabbed to twice.
  const stickyBar = (
  <div
    data-sticky-cta
    aria-hidden={ctaVisible}
    inert={ctaVisible}
    className={`fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur-md transition-transform duration-500 ease-[var(--ease-silk)] lg:hidden ${
      ctaVisible ? "translate-y-full" : "translate-y-0"
    }`}
  >
    <div className="mx-auto flex max-w-xl items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="truncate font-serif text-xl font-light leading-tight"><PriceText text={priceText} /></p>
        {choice && <p className="truncate text-xs text-ink-soft">{choice}</p>}
      </div>
      {unavailable ? (
        <button type="button" className="btn btn-solid min-h-12 shrink-0 px-5" onClick={ask}>Ask when back</button>
      ) : (
        <>
          <button type="button" className="btn btn-ghost min-h-12 shrink-0 px-4" onClick={ask}>Ask</button>
          <button type="button" className="btn btn-solid min-h-12 shrink-0 px-5" onClick={placeOrder}>Place order</button>
        </>
      )}
    </div>
  </div>
  );

  return (
    <div className="space-y-8">
      <p className="font-serif text-3xl font-light" aria-live="polite"><PriceText text={priceText} /></p>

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

      <div className="space-y-3" ref={ctaRef}>
        {unavailable ? (
          <button type="button" className="btn btn-solid w-full" onClick={ask}>Ask when it’s back</button>
        ) : (
          <>
            <button type="button" className="btn btn-solid w-full" onClick={placeOrder}>Place order</button>
            <button type="button" className="btn btn-ghost w-full" onClick={ask}>Ask a question</button>
          </>
        )}
        <p className="text-center text-xs text-ink-faint" aria-live="polite">
          {unavailable ? "Bas ek message — we usually reply within the hour." : "No payment now — we confirm price & delivery on WhatsApp."}
        </p>
      </div>

      {/* Sticky bar (phones only), rendered straight into <body> so page animations can't move it. */}
      {mounted && createPortal(stickyBar, document.body)}
      {sheet && (
        <InquirySheet
          intent={unavailable ? "inquiry" : sheet}
          productId={productId}
          variantId={variant?.id ?? null}
          productName={productName}
          variantLabel={choice}
          priceText={priceText}
          unavailable={unavailable}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}
