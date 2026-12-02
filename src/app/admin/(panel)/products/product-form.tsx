"use client";

import { useActionState, useRef, useState, useTransition, type FormEvent } from "react";
import { Field, FormError, Select, TextArea } from "@/components/admin/field";
import {
  AVAILABILITIES, PRICE_MODES, PRICE_MODE_LABEL, PRODUCT_STATUSES, STATUS_HINT,
  type Availability, type PriceMode, type ProductStatus,
} from "@/lib/admin/product-options";
import { availabilityLabel } from "@/lib/format";
import { slugify } from "@/lib/slug";
import { saveProduct } from "./actions";
import { PhotoManager, type PhotoItem } from "./photo-manager";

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
  photos: PhotoItem[];
}

type CategoryOption = { id: string; label: string; depth: number; active: boolean };

// Server actions accept up to 3 MB per save; leave room for the text fields.
// (Each new photo is at most 420 KB, so up to 6 new photos fit in one save.)
const MAX_UPLOAD_BYTES = 2.7 * 1024 * 1024;

export function ProductForm({ initial, categories }: { initial: ProductFormValues; categories: CategoryOption[] }) {
  const [state, action, pending] = useActionState(saveProduct, undefined);
  const [, startTransition] = useTransition();
  const [name, setName] = useState(initial.name);
  const [slug, setSlug] = useState(initial.slug);
  const slugTouched = useRef(Boolean(initial.id));
  const [primary, setPrimary] = useState(initial.primaryCategoryId);
  const [priceMode, setPriceMode] = useState<PriceMode>(initial.priceMode);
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
      bytes += p.blobs[600].size + p.blobs[1200].size;
      fd.set(`photo-${p.key}-600`, new File([p.blobs[600]], `${p.key}-600.webp`, { type: "image/webp" }));
      fd.set(`photo-${p.key}-1200`, new File([p.blobs[1200]], `${p.key}-1200.webp`, { type: "image/webp" }));
      fd.set(`photo-${p.key}-tone`, p.blobs.tone);
    }
    if (bytes > MAX_UPLOAD_BYTES) {
      setLocalError("That's a lot of new photos for one save. Remove a few, save, then add the rest.");
      return;
    }
    startTransition(() => action(fd));
  }

  const priceHint =
    priceMode === "show" ? "In rupees, e.g. 1499" : "Kept for your records only. Visitors won’t see it.";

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
          label="Web address" name="slug" value={slug} error={fe?.slug}
          hint={`Link: /p/${slug || "your-product"}${initial.id ? " · old links keep working if you change it" : ""}`}
          onChange={(e) => { slugTouched.current = true; setSlug(e.target.value); }}
        />
        <Field label="Brand (optional)" name="brand" defaultValue={initial.brand} error={fe?.brand} maxLength={80} />
        <TextArea label="Short description" name="shortDescription" rows={2} defaultValue={initial.shortDescription}
          error={fe?.shortDescription} maxLength={300} hint="One line under the name, e.g. “Hand-finished lace, 2 inch, sold per metre”." />
        <TextArea label="Full description" name="description" rows={6} defaultValue={initial.description}
          error={fe?.description} hint="Material, size, care, what’s included. Plain sentences are best." />

        <fieldset className="space-y-6 border-t border-line pt-7">
          <legend className="eyebrow mb-2">Categories</legend>
          <Select label="Main category" name="primaryCategoryId" value={primary} error={fe?.primaryCategoryId}
            onChange={(e) => setPrimary(e.target.value)} hint="Decides the product’s breadcrumb and main listing.">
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

        <PhotoManager initial={initial.photos} productName={name} error={fe?.photos?.[0]}
          onChange={(items) => { photos.current = items; }} />
      </div>

      <div className="space-y-7">
        <Select label="Status" name="status" defaultValue={initial.status} error={fe?.status}>
          {PRODUCT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_HINT[s]}</option>)}
        </Select>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" name="isFeatured" defaultChecked={initial.isFeatured} className="size-4 accent-current" />
          Featured on the home page
        </label>

        <fieldset className="space-y-6 border-t border-line pt-7">
          <legend className="eyebrow mb-2">Price</legend>
          <Select label="On the website" name="priceMode" value={priceMode} onChange={(e) => setPriceMode(e.target.value as PriceMode)}>
            {PRICE_MODES.map((m) => <option key={m} value={m}>{PRICE_MODE_LABEL[m]}</option>)}
          </Select>
          <Field label="Price (₹)" name="price" inputMode="decimal" defaultValue={initial.price} error={fe?.price} hint={priceHint} />
          <Field label="Was (₹, optional)" name="compareAtPrice" inputMode="decimal" defaultValue={initial.compareAtPrice}
            error={fe?.compareAtPrice} hint="Shows the old price crossed out." />
          <Select label="Availability" name="availability" defaultValue={initial.availability}>
            {AVAILABILITIES.map((a) => <option key={a} value={a}>{availabilityLabel[a]}</option>)}
          </Select>
        </fieldset>

        <button type="submit" className="btn btn-solid w-full" disabled={pending}>
          {pending ? "Saving…" : "Save product"}
        </button>
      </div>
    </form>
  );
}
