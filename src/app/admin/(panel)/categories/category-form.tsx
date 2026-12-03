"use client";

import { useActionState, useRef, useState, useTransition, type FormEvent } from "react";
import { Field, FormError, Select, TextArea } from "@/components/admin/field";
import { GooglePreview } from "@/components/admin/google-preview";
import { routeInquiry, routeLabel, type RoutingCategory } from "@/lib/inquiry-routing";
import { prettyPhone } from "@/lib/phone";
import { slugify } from "@/lib/slug";
import { saveCategory } from "./actions";
import type { ProcessedImage } from "@/lib/images/resize";
import { ImageInput } from "./image-input";

export interface CategoryFormValues {
  id?: string;
  name: string;
  slug: string;
  parentId: string | null;
  status: "active" | "inactive";
  description: string;
  seoTitle: string;
  seoDescription: string;
  inquiryWhatsapp: string;
  imageUrl: string | null;
}

function Counter({ value, max }: { value: string; max: number }) {
  return <span className={`text-[11px] ${value.length > max ? "text-red-700" : "text-ink-faint"}`}>{value.length}/{max}</span>;
}

export function CategoryForm({
  initial,
  parentOptions,
  routing,
  siteDefault,
}: {
  initial: CategoryFormValues;
  parentOptions: { id: string; label: string; path: string }[];
  /** All categories with their numbers, to show where inquiries go when this field is empty. */
  routing: RoutingCategory[];
  siteDefault: string | null;
}) {
  const [state, action, pending] = useActionState(saveCategory, undefined);
  const [, startTransition] = useTransition();
  const [name, setName] = useState(initial.name);
  const [slug, setSlug] = useState(initial.slug);
  const slugTouched = useRef(Boolean(initial.id));
  const [parentId, setParentId] = useState(initial.parentId ?? "");
  const parentPath = parentOptions.find((o) => o.id === parentId)?.path;
  const [description, setDescription] = useState(initial.description);
  const [seoTitle, setSeoTitle] = useState(initial.seoTitle);
  const [whatsapp, setWhatsapp] = useState(initial.inquiryWhatsapp);
  // Empty field → the parent chain or the site default decides.
  const inherited = routeInquiry(null, parentId || null, routing, siteDefault);
  const [seoDescription, setSeoDescription] = useState(initial.seoDescription);
  const image = useRef<ProcessedImage | null>(null);
  const removeImage = useRef(false);
  const fe = state?.fieldErrors;

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (image.current) {
      fd.set("image600", new File([image.current[600]], "image-600.webp", { type: "image/webp" }));
      fd.set("image900", new File([image.current[900]], "image-900.webp", { type: "image/webp" }));
      fd.set("image1200", new File([image.current[1200]], "image-1200.webp", { type: "image/webp" }));
      fd.set("imagetone", image.current.tone);
    }
    fd.set("removeImage", removeImage.current ? "1" : "0");
    startTransition(() => action(fd));
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-10 lg:grid-cols-[1fr_260px]" noValidate>
      <div className="space-y-7">
        <FormError message={state?.error} />
        {initial.id && <input type="hidden" name="id" value={initial.id} />}

        <Field
          label="Name" name="name" required value={name} error={fe?.name} maxLength={120}
          onChange={(e) => { setName(e.target.value); if (!slugTouched.current) setSlug(slugify(e.target.value)); }}
        />
        <Field
          label="Web address" name="slug" value={slug} error={fe?.slug} maxLength={120}
          hint={`Link: /c/${parentPath ? `${parentPath}/` : ""}${slug || "your-category"}`}
          onChange={(e) => { slugTouched.current = true; setSlug(e.target.value); }}
        />
        <Select label="Inside" name="parentId" value={parentId} onChange={(e) => setParentId(e.target.value)} error={fe?.parentId}>
          <option value="">— Top level —</option>
          {parentOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </Select>
        <TextArea label="Description" name="description" value={description} onChange={(e) => setDescription(e.target.value)} error={fe?.description}
          hint="Shown at the top of the category page. One or two calm sentences work best." />

        <fieldset className="space-y-4 border-t border-line pt-7">
          <legend className="eyebrow mb-2">WhatsApp for inquiries (optional)</legend>
          <Field label="WhatsApp number" name="inquiryWhatsapp" type="tel" inputMode="tel" value={whatsapp} error={fe?.inquiryWhatsapp}
            onChange={(e) => setWhatsapp(e.target.value)} placeholder="e.g. 98123 45678"
            hint={whatsapp.trim()
              ? "Inquiries for products in this category (and its sub-categories) go to this number, unless a product has its own."
              : inherited.number
                ? `Empty: inquiries go to ${prettyPhone(inherited.number)} (${routeLabel(inherited)}).`
                : "Empty: no number set yet — add a site default in Settings."} />
          <p className="text-xs text-ink-faint">Use a business number: visitors see it when WhatsApp opens.</p>
        </fieldset>

        <fieldset className="space-y-6 border-t border-line pt-7">
          <legend className="eyebrow mb-2">Google listing (optional)</legend>
          <GooglePreview title={seoTitle || name} description={seoDescription || description}
            path={`c/${parentPath ? `${parentPath}/` : ""}${slug}`} />
          <Field label="SEO title" name="seoTitle" value={seoTitle} error={fe?.seoTitle}
            onChange={(e) => setSeoTitle(e.target.value)} hint="Leave empty to use the name." extra={<Counter value={seoTitle} max={70} />} />
          <TextArea label="SEO description" name="seoDescription" rows={3} value={seoDescription} error={fe?.seoDescription}
            onChange={(e) => setSeoDescription(e.target.value)} extra={<Counter value={seoDescription} max={170} />}
            hint="Leave empty to use the description." />
        </fieldset>
      </div>

      <div className="space-y-8">
        <ImageInput
          currentUrl={initial.imageUrl}
          onChange={(img) => { image.current = img; }}
          onRemoveChange={(r) => { removeImage.current = r; }}
        />
        <Select label="Visibility" name="status" defaultValue={initial.status}>
          <option value="active">Active — shown on the website</option>
          <option value="inactive">Hidden</option>
        </Select>
        <button type="submit" className="btn btn-solid w-full" disabled={pending}>
          {pending ? "Saving…" : "Save category"}
        </button>
      </div>
    </form>
  );
}
