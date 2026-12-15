"use client";

import Link from "next/link";
import { useActionState, useRef, useState, useTransition, type FormEvent } from "react";
import { Field, FormError, Select, TextArea } from "@/components/admin/field";
import type { PickerCategory, PickerProduct } from "@/lib/admin/home";
import {
  MAX_PICKED, PRODUCT_SOURCES, PRODUCT_SOURCE_LABEL, SECTION_LABEL, type PhotoSlot, type SectionContent,
} from "@/lib/home/schema";
import type { ProcessedImage } from "@/lib/images/resize";
import { saveHomeSection } from "./actions";
import { PhotoSlotInput } from "./photo-slot";
import { CategoryPicker, ProductPicker } from "./pickers";

/** Add or edit one home page section. The fields depend on the section type. */
export function SectionForm({
  id, section, productIds, categoryIds, products, categories, uploadUrls,
}: {
  id?: string;
  section: SectionContent;
  productIds: string[];
  categoryIds: string[];
  products: PickerProduct[];
  categories: PickerCategory[];
  uploadUrls: [string | null, string | null];
}) {
  const [state, action, pending] = useActionState(saveHomeSection, undefined);
  const [, startTransition] = useTransition();
  const images = useRef<[ProcessedImage | null, ProcessedImage | null]>([null, null]);
  const fe = state?.fieldErrors;
  const [source, setSource] = useState(section.type === "products" ? section.content.source : "picked");
  const [mode, setMode] = useState(section.type === "categories" ? section.content.mode : "all");

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    images.current.forEach((img, i) => {
      if (!img || fd.get(`photo${i}Kind`) !== "upload") return;
      fd.set(`photo${i}600`, new File([img[600]], `photo-${i}-600.webp`, { type: "image/webp" }));
      fd.set(`photo${i}900`, new File([img[900]], `photo-${i}-900.webp`, { type: "image/webp" }));
      fd.set(`photo${i}1200`, new File([img[1200]], `photo-${i}-1200.webp`, { type: "image/webp" }));
      fd.set(`photo${i}tone`, img.tone);
    });
    startTransition(() => action(fd));
  }

  const photoSlots = (emptyLabel: string, photos: readonly PhotoSlot[]) => (
    <div className="grid gap-5 lg:grid-cols-2">
      {([0, 1] as const).map((i) => (
        <PhotoSlotInput key={i} index={i} initial={photos[i] ?? null} uploadUrl={uploadUrls[i]} products={products}
          emptyLabel={emptyLabel} error={fe?.[`photo${i}`]} onImage={(img) => { images.current[i] = img; }} />
      ))}
    </div>
  );

  return (
    <form onSubmit={onSubmit} className="max-w-3xl space-y-8" noValidate>
      {id ? <input type="hidden" name="id" value={id} /> : <input type="hidden" name="type" value={section.type} />}
      <FormError message={state?.error} />

      {section.type === "hero" && (() => {
        const c = section.content;
        return (
          <>
            <Field label="Small line above the headline" name="eyebrow" defaultValue={c.eyebrow} maxLength={60} error={fe?.eyebrow} />
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Headline" name="line1" defaultValue={c.line1} maxLength={60} required error={fe?.line1} />
              <Field label="Headline, 2nd line (in italics)" name="line2" defaultValue={c.line2} maxLength={60} error={fe?.line2} />
            </div>
            <TextArea label="Text" name="text" rows={3} defaultValue={c.text} maxLength={400} error={fe?.text} />
            <LinkFields prefix="primary" title="Main button" label={c.primary.label} href={c.primary.href} fe={fe} />
            <LinkFields prefix="secondary" title="Second button" label={c.secondary.label} href={c.secondary.href} fe={fe} />
            {photoSlots("Automatic (a featured product)", c.photos)}
          </>
        );
      })()}

      {section.type === "categories" && (
        <>
          <Field label="Heading" name="heading" defaultValue={section.content.heading} maxLength={80} error={fe?.heading} />
          <fieldset>
            <legend className="eyebrow mb-3">Which categories</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {([["all", "All main categories", "New main categories appear automatically."], ["picked", "Pick categories", "Choose which ones, in your order."]] as const).map(([m, label, hint]) => (
                <label key={m} className="flex cursor-pointer gap-3 border border-line p-4 has-[:checked]:border-ink">
                  <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="mt-1 accent-[var(--color-ink)]" />
                  <span><span className="block text-[15px]">{label}</span><span className="block text-sm text-ink-soft">{hint}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          {mode === "picked" && <CategoryPicker categories={categories} initial={categoryIds} error={fe?.categoryIds} />}
        </>
      )}

      {section.type === "products" && (() => {
        const c = section.content;
        return (
          <>
            <Field label="Heading" name="heading" defaultValue={c.heading} maxLength={80} required error={fe?.heading}
              placeholder="e.g. Winter special" />
            <Field label="Short text (optional)" name="text" defaultValue={c.text} maxLength={200} error={fe?.text}
              hint="Shown next to the heading on computers." />
            <fieldset>
              <legend className="eyebrow mb-3">Which products</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {PRODUCT_SOURCES.map((s) => (
                  <label key={s} className="flex cursor-pointer gap-3 border border-line p-4 has-[:checked]:border-ink">
                    <input type="radio" name="source" value={s} checked={source === s} onChange={() => setSource(s)} className="mt-1 accent-[var(--color-ink)]" />
                    <span>
                      <span className="block text-[15px]">{PRODUCT_SOURCE_LABEL[s]}</span>
                      <span className="block text-sm text-ink-soft">{SOURCE_HINT[s]}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            {source === "category" && (
              <Select label="Category" name="categoryId" defaultValue={c.categoryId ?? ""} error={fe?.categoryId}>
                <option value="">Choose a category…</option>
                {categories.map((cat) => <option key={cat.id} value={cat.id}>{"— ".repeat(cat.depth)}{cat.name}</option>)}
              </Select>
            )}
            {source === "picked" && <ProductPicker products={products} initial={productIds} error={fe?.productIds} />}
            <Field label="Show at most" name="limit" type="number" inputMode="numeric" min={1} max={MAX_PICKED}
              defaultValue={c.limit} error={fe?.limit} className="h-12 w-32 border border-line bg-transparent px-4 text-[15px] outline-none focus:border-ink"
              hint={`1–${MAX_PICKED} products. 8 fills two rows on a computer.`} />
          </>
        );
      })()}

      {section.type === "spotlight" && (() => {
        const c = section.content;
        return (
          <>
            <Field label="Small line above the heading" name="eyebrow" defaultValue={c.eyebrow} maxLength={60} error={fe?.eyebrow}
              placeholder="e.g. The Edit" />
            <Field label="Heading" name="heading" defaultValue={c.heading} maxLength={80} required error={fe?.heading} />
            <TextArea label="Text" name="text" rows={4} defaultValue={c.text} maxLength={400} error={fe?.text} />
            <LinkFields prefix="button" title="Button" label={c.button.label} href={c.button.href} fe={fe} />
            {photoSlots("No photo", c.photos)}
          </>
        );
      })()}

      {section.type === "quote" && (
        <>
          <TextArea label="Quote" name="quote" rows={3} defaultValue={section.content.quote} maxLength={300} required error={fe?.quote}
            hint="Without quotation marks: they're added for you." />
          <Field label="Small caption (optional)" name="caption" defaultValue={section.content.caption} maxLength={60} error={fe?.caption} />
        </>
      )}

      <div className="flex flex-wrap items-center gap-4 border-t border-line pt-8">
        <button type="submit" className="btn btn-solid" disabled={pending}>
          {pending ? "Saving…" : id ? "Save changes" : `Add ${SECTION_LABEL[section.type].toLowerCase()} section`}
        </button>
        <Link href="/admin/content/home" className="link-quiet text-sm">Cancel</Link>
      </div>
    </form>
  );
}

const SOURCE_HINT = {
  picked: "Choose the products and their order yourself.",
  featured: "Products ticked “Featured” (newest ones if none are).",
  newest: "The most recently added products.",
  category: "Products from one category (and its sub-categories).",
} as const;

function LinkFields({ prefix, title, label, href, fe }: {
  prefix: string; title: string; label: string; href: string; fe?: Record<string, string[]>;
}) {
  return (
    <fieldset>
      <legend className="eyebrow mb-3">{title}</legend>
      <div className="grid gap-5 sm:grid-cols-[1fr_1.4fr]">
        <Field label="Text" name={`${prefix}Label`} defaultValue={label} maxLength={40} error={fe?.[`${prefix}Label`]} />
        <Field label="Link" name={`${prefix}Href`} defaultValue={href} maxLength={500} error={fe?.[`${prefix}Href`]}
          placeholder="/c/fashion" hint="A page on this site (e.g. /c/fashion, /p/linen-throw) or https://… Leave both empty to hide the button." />
      </div>
    </fieldset>
  );
}
