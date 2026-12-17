"use client";

import { useActionState, useRef, useState, useTransition, type FormEvent } from "react";
import { Field, FormError, Select, TextArea } from "@/components/admin/field";
import { GooglePreview } from "@/components/admin/google-preview";
import { rupees, toRupeesText } from "@/lib/admin/money";
import { categoryMargin, marginOf, marginPercent, priceFromMargin, toMarginText, type CategoryMargin } from "@/lib/admin/pricing";
import {
  AVAILABILITIES, PRICE_MODES, PRICE_MODE_LABEL, PRODUCT_STATUSES, STATUS_HINT,
  type Availability, type PriceMode, type ProductStatus,
} from "@/lib/admin/product-options";
import type { VariantAxis, VariantRowInput } from "@/lib/admin/variants";
import { availabilityLabel } from "@/lib/format";
import { routeInquiry, routeLabel, type RoutingCategory } from "@/lib/inquiry-routing";
import { prettyPhone } from "@/lib/phone";
import { slugify } from "@/lib/slug";
import { saveProduct } from "./actions";
import { PhotoManager, type PhotoItem } from "./photo-manager";
import { VariantsEditor } from "./variants-editor";

export interface ProductFormValues {
  id?: string;
  name: string;
  slug: string;
  brand: string;
  shortDescription: string;
  description: string;
  primaryCategoryId: string;
  extraCategoryIds: string[];
  priceMode: PriceMode;
  price: string; // rupees, as typed
  compareAtPrice: string;
  availability: Availability;
  status: ProductStatus;
  isFeatured: boolean;
  trackStock: boolean;
  stockQty: string;
  publishAt: string; // India time, "YYYY-MM-DDTHH:mm" or ""
  seoTitle: string;
  seoDescription: string;
  inquiryWhatsapp: string;
  variantAxes: VariantAxis[];
  variantRows: VariantRowInput[];
  photos: PhotoItem[];
  /** 🔒 D37 — only for roles that may see sourcing; undefined = fields not shown at all. */
  pricing?: { sourcePrice: string; margin: string; followCategory: boolean };
}

function Counter({ value, max }: { value: string; max: number }) {
  return <span className={`text-[11px] ${value.length > max ? "text-red-700" : "text-ink-faint"}`}>{value.length}/{max}</span>;
}

type CategoryOption = { id: string; label: string; depth: number; active: boolean };

// Server actions accept up to 3 MB per save; leave room for the text fields.
// (Each new photo is at most 620 KB, usually ~200 KB, so several fit in one save.)
const MAX_UPLOAD_BYTES = 2.7 * 1024 * 1024;

export function ProductForm({
  initial,
  categories,
  routing,
  siteDefault,
  categoryMargins = [],
}: {
  initial: ProductFormValues;
  categories: CategoryOption[];
  /** All categories with their WhatsApp numbers, to preview where inquiries go. */
  routing: RoutingCategory[];
  siteDefault: string | null;
  /** 🔒 D42 — category margins; only passed to roles that may see pricing. */
  categoryMargins?: CategoryMargin[];
}) {
  const [state, action, pending] = useActionState(saveProduct, undefined);
  const [, startTransition] = useTransition();
  const [name, setName] = useState(initial.name);
  const [slug, setSlug] = useState(initial.slug);
  const slugTouched = useRef(Boolean(initial.id));
  const [primary, setPrimary] = useState(initial.primaryCategoryId);
  const [priceMode, setPriceMode] = useState<PriceMode>(initial.priceMode);
  const [price, setPrice] = useState(initial.price);
  const [sourcePrice, setSourcePrice] = useState(initial.pricing?.sourcePrice ?? "");
  const [margin, setMargin] = useState(initial.pricing?.margin ?? "");
  const [followCategory, setFollowCategory] = useState(initial.pricing?.followCategory ?? true);
  const [shortDescription, setShortDescription] = useState(initial.shortDescription);
  const [trackStock, setTrackStock] = useState(initial.trackStock);
  const [hasVariants, setHasVariants] = useState(initial.variantRows.length > 0);
  const [seoTitle, setSeoTitle] = useState(initial.seoTitle);
  const [whatsapp, setWhatsapp] = useState(initial.inquiryWhatsapp);
  const inherited = routeInquiry(null, primary || null, routing, siteDefault);
  const [seoDescription, setSeoDescription] = useState(initial.seoDescription);
  const [localError, setLocalError] = useState<string | null>(null);
  const photos = useRef<PhotoItem[]>(initial.photos);
  const fe = state?.fieldErrors;

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLocalError(null);
    const fd = new FormData(e.currentTarget);
    let bytes = 0;
    fd.set(
      "photos",
      JSON.stringify(photos.current.map((p) => (p.id ? { id: p.id, alt: p.alt } : { key: p.key, alt: p.alt }))),
    );
    for (const p of photos.current) {
      if (!p.blobs || !p.key) continue;
      bytes += p.blobs[600].size + p.blobs[900].size + p.blobs[1200].size;
      fd.set(`photo-${p.key}-600`, new File([p.blobs[600]], `${p.key}-600.webp`, { type: "image/webp" }));
      fd.set(`photo-${p.key}-900`, new File([p.blobs[900]], `${p.key}-900.webp`, { type: "image/webp" }));
      fd.set(`photo-${p.key}-1200`, new File([p.blobs[1200]], `${p.key}-1200.webp`, { type: "image/webp" }));
      fd.set(`photo-${p.key}-tone`, p.blobs.tone);
    }
    if (bytes > MAX_UPLOAD_BYTES) {
      setLocalError("That's a lot of new photos for one save. Remove a few, save, then add the rest.");
      return;
    }
    startTransition(() => action(fd));
  }

  // Source price + margin → price (₹10 rounding), worked out as you type. The price stays editable.
  const parsedSource = rupees.safeParse(sourcePrice);
  const sourcePaise = parsedSource.success ? parsedSource.data : null;
  // D42: following the category's margin (when there is one, and a source price) fixes the price.
  const catMargin = categoryMargin(primary || null, categoryMargins);
  const locked = Boolean(initial.pricing && followCategory && catMargin && sourcePaise !== null);
  const shownPrice = locked ? toRupeesText(priceFromMargin(sourcePaise!, catMargin!.margin)) : price;
  const parsedPrice = rupees.safeParse(shownPrice);
  const realMargin = sourcePaise && parsedPrice.success && parsedPrice.data !== null ? marginOf(sourcePaise, parsedPrice.data) : null;
  /** Leaving the locked state keeps the price and margin it showed, so nothing jumps. */
  function unlock() {
    if (!locked) return;
    setPrice(shownPrice);
    setMargin(toMarginText(catMargin!.margin));
  }
  function recalc(nextSource: string, nextMargin: string) {
    const s = rupees.safeParse(nextSource);
    const m = marginPercent.safeParse(nextMargin);
    if (s.success && s.data !== null && m.success && m.data !== null) setPrice(toRupeesText(priceFromMargin(s.data, m.data)));
  }

  const priceHint = locked
    ? `Worked out from the category margin (${toMarginText(catMargin!.margin)}%). Untick “Use the category margin” to set it yourself.`
    : initial.pricing && sourcePaise
    ? realMargin === null ? "Our price." : `Our price · ${realMargin}% on the source price.`
    : priceMode === "show" ? "In rupees, e.g. 1499" : "Kept for your records only. Visitors won’t see it.";

  return (
    <form onSubmit={onSubmit} className="grid gap-10 lg:grid-cols-[1fr_280px]" noValidate>
      <div className="min-w-0 space-y-7">
        <FormError message={localError ?? state?.error} />
        {initial.id && <input type="hidden" name="id" value={initial.id} />}

        <Field
          label="Name" name="name" required value={name} error={fe?.name} maxLength={160}
          onChange={(e) => { setName(e.target.value); if (!slugTouched.current) setSlug(slugify(e.target.value)); }}
        />
        <Field
          label="Web address" name="slug" value={slug} error={fe?.slug} maxLength={120}
          hint={`Link: /p/${slug || "your-product"}${initial.id ? " · old links keep working if you change it" : ""}`}
          onChange={(e) => { slugTouched.current = true; setSlug(e.target.value); }}
        />
        <Field label="Brand (optional)" name="brand" defaultValue={initial.brand} error={fe?.brand} maxLength={80} />
        <TextArea label="Short description" name="shortDescription" rows={2} value={shortDescription}
          onChange={(e) => setShortDescription(e.target.value)} error={fe?.shortDescription} maxLength={300} hint="One line under the name, e.g. “Hand-finished lace, 2 inch, sold per metre”." />
        <TextArea label="Full description" name="description" rows={6} defaultValue={initial.description}
          error={fe?.description} hint="Material, size, care, what’s included. Plain sentences are best." />

        <fieldset className="space-y-6 border-t border-line pt-7">
          <legend className="eyebrow mb-2">Categories</legend>
          <Select label="Main category" name="primaryCategoryId" value={primary} error={fe?.primaryCategoryId}
            onChange={(e) => {
              // Moving to a category without a margin keeps the price it showed (D42).
              if (locked && !categoryMargin(e.target.value || null, categoryMargins)) unlock();
              setPrimary(e.target.value);
            }} hint="Decides the product’s breadcrumb and main listing.">
            <option value="">— Choose —</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.label}{c.active ? "" : " (hidden)"}</option>
            ))}
          </Select>
          <div>
            <p className="eyebrow mb-2">Also show in (optional)</p>
            <div className="max-h-56 overflow-y-auto border border-line px-4 py-2">
              {categories.map((c) => (
                <label key={c.id} className="flex min-h-9 cursor-pointer items-center gap-3 text-sm"
                  style={{ paddingLeft: `${c.depth * 16}px` }}>
                  <input type="checkbox" name="extraCategoryIds" value={c.id} disabled={c.id === primary}
                    defaultChecked={initial.extraCategoryIds.includes(c.id)} className="size-4 accent-current" />
                  <span className={c.id === primary ? "text-ink-faint" : ""}>{c.label.replace(/^(— )+/, "")}</span>
                </label>
              ))}
            </div>
          </div>
        </fieldset>

        <VariantsEditor initialAxes={initial.variantAxes} initialRows={initial.variantRows} trackStock={trackStock}
          basePrice={shownPrice} error={fe?.variants?.[0]} onCountChange={(n) => setHasVariants(n > 0)} />

        <PhotoManager initial={initial.photos} productName={name} error={fe?.photos?.[0]}
          onChange={(items) => { photos.current = items; }} />

        <fieldset className="space-y-6 border-t border-line pt-7">
          <legend className="eyebrow mb-2">Google listing (optional)</legend>
          <GooglePreview title={seoTitle || name} description={seoDescription || shortDescription} path={`p/${slug}`} />
          <Field label="SEO title" name="seoTitle" value={seoTitle} error={fe?.seoTitle} maxLength={70}
            onChange={(e) => setSeoTitle(e.target.value)} hint="Leave empty to use the name." extra={<Counter value={seoTitle} max={70} />} />
          <TextArea label="SEO description" name="seoDescription" rows={3} value={seoDescription} error={fe?.seoDescription} maxLength={170}
            onChange={(e) => setSeoDescription(e.target.value)} extra={<Counter value={seoDescription} max={170} />}
            hint="Leave empty to use the short description. Say what it is and why it’s good, in one or two sentences." />
        </fieldset>
      </div>

      <div className="space-y-7">
        <Select label="Status" name="status" defaultValue={initial.status} error={fe?.status}>
          {PRODUCT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_HINT[s]}</option>)}
        </Select>
        <Field label="Go live on (optional)" name="publishAt" type="datetime-local" defaultValue={initial.publishAt}
          error={fe?.publishAt} hint="India time. With Status “Live”, it appears on the website from then. Empty = right away." />
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" name="isFeatured" defaultChecked={initial.isFeatured} className="size-4 accent-current" />
          Featured on the home page
        </label>

        <fieldset className="space-y-6 border-t border-line pt-7">
          <legend className="eyebrow mb-2">Price</legend>
          <Select label="On the website" name="priceMode" value={priceMode} onChange={(e) => setPriceMode(e.target.value as PriceMode)}>
            {PRICE_MODES.map((m) => <option key={m} value={m}>{PRICE_MODE_LABEL[m]}</option>)}
          </Select>
          {initial.pricing && (
            <div className="space-y-4">
              <input type="hidden" name="pricingShown" value="1" />
              <Field label="Source price (₹, optional)" name="sourcePrice" inputMode="decimal" value={sourcePrice} error={fe?.sourcePrice}
                onChange={(e) => {
                  setSourcePrice(e.target.value);
                  // Clearing the source price while locked keeps the price it showed.
                  if (locked && !rupees.safeParse(e.target.value).data) unlock();
                  else recalc(e.target.value, margin);
                }}
                hint="🔒 What it costs at the source. Never shown on the website." />
              <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
                <input type="checkbox" name="followCategory" checked={followCategory} className="mt-1 size-4 accent-current"
                  onChange={(e) => { if (!e.target.checked) unlock(); setFollowCategory(e.target.checked); }} />
                <span>
                  Use the category margin
                  <span className="mt-1 block text-xs text-ink-faint">
                    {!followCategory
                      ? "Off: this product keeps its own margin. Changing the category margin won’t touch it."
                      : catMargin
                        ? `🔒 ${toMarginText(catMargin.margin)}% from ${catMargin.from}. When that changes, this price follows.`
                        : "🔒 No category margin set yet: uses the margin below until one is set."}
                  </span>
                </span>
              </label>
              <Field label="Margin (%, optional)" name="margin" inputMode="decimal" error={fe?.margin}
                value={locked ? toMarginText(catMargin!.margin) : margin} readOnly={locked}
                onChange={(e) => { setMargin(e.target.value); recalc(sourcePrice, e.target.value); }}
                hint={locked ? "🔒 From the category." : "🔒 Added on top: ₹1,000 + 20% = ₹1,200 (rounded to ₹10). Leave both empty to type the price yourself."} />
            </div>
          )}
          <Field label="Price (₹)" name="price" inputMode="decimal" value={shownPrice} readOnly={locked}
            onChange={(e) => setPrice(e.target.value)} error={fe?.price} hint={priceHint} />
          <Field label="Was (₹, optional)" name="compareAtPrice" inputMode="decimal" defaultValue={initial.compareAtPrice}
            error={fe?.compareAtPrice} hint="Shows the old price crossed out." />
          <Select label="Availability" name="availability" defaultValue={initial.availability}>
            {AVAILABILITIES.map((a) => <option key={a} value={a}>{availabilityLabel[a]}</option>)}
          </Select>
        </fieldset>

        <fieldset className="space-y-4 border-t border-line pt-7">
          <legend className="eyebrow mb-2">Stock</legend>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" name="trackStock" checked={trackStock} onChange={(e) => setTrackStock(e.target.checked)}
              className="size-4 accent-current" />
            Track how many I have
          </label>
          {trackStock && !hasVariants && (
            <Field label="In stock" name="stockQty" inputMode="numeric" defaultValue={initial.stockQty} error={fe?.stockQty}
              hint="At 0 the website shows “Currently unavailable”." />
          )}
          {trackStock && hasVariants && <p className="text-xs text-ink-faint">Set the stock for each variant in the Variants table.</p>}
          {!trackStock && <p className="text-xs text-ink-faint">Off: availability is whatever you choose above.</p>}
        </fieldset>

        <fieldset className="space-y-3 border-t border-line pt-7">
          <legend className="eyebrow mb-2">WhatsApp for inquiries</legend>
          <Field label="Own number (optional)" name="inquiryWhatsapp" type="tel" inputMode="tel" value={whatsapp} error={fe?.inquiryWhatsapp}
            onChange={(e) => setWhatsapp(e.target.value)} placeholder="e.g. 98123 45678"
            hint={whatsapp.trim()
              ? "This product’s inquiries go to this number."
              : inherited.number
                ? `Empty: inquiries go to ${prettyPhone(inherited.number)} (${routeLabel(inherited)}).`
                : "Empty: no number set yet — add a site default in Settings."} />
        </fieldset>

        <button type="submit" className="btn btn-solid w-full" disabled={pending}>
          {pending ? "Saving…" : "Save product"}
        </button>
      </div>
    </form>
  );
}
