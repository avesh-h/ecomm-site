"use client";

/* eslint-disable @next/next/no-img-element -- small admin preview straight from Storage */
import { useState } from "react";
import type { PickerProduct } from "@/lib/admin/home";
import type { PhotoSlot } from "@/lib/home/schema";
import type { ProcessedImage } from "@/lib/images/resize";
import { ImageInput } from "../../categories/image-input";

type Mode = "none" | "upload" | "product";

/**
 * One photo of a Hero / Spotlight section: nothing (or the automatic photo), your own upload,
 * or a product's first photo (it then links to that product).
 * Sends `photo<i>Kind` = none | keep | upload | product (+ `photo<i>ProductId`); the uploaded
 * files themselves are added by the form on submit.
 */
export function PhotoSlotInput({
  index, initial, uploadUrl, products, emptyLabel, error, onImage,
}: {
  index: 0 | 1;
  initial: PhotoSlot;
  /** Preview of the currently saved upload (if the saved photo is an upload). */
  uploadUrl: string | null;
  products: PickerProduct[];
  emptyLabel: string;
  error?: string[];
  onImage: (img: ProcessedImage | null) => void;
}) {
  const [mode, setMode] = useState<Mode>(initial?.kind ?? "none");
  const [productId, setProductId] = useState(initial?.kind === "product" ? initial.productId : "");
  const [hasNew, setHasNew] = useState(false);
  const withPhotos = products.filter((p) => p.thumb);
  const chosen = products.find((p) => p.id === productId);
  const keepUpload = mode === "upload" && !hasNew && initial?.kind === "upload";
  const kind = mode === "upload" ? (keepUpload ? "keep" : "upload") : mode;
  const name = `photo${index}`;

  return (
    <fieldset className="border border-line p-5">
      <legend className="eyebrow px-2">Photo {index + 1}</legend>
      <input type="hidden" name={`${name}Kind`} value={kind} />
      {mode === "product" && <input type="hidden" name={`${name}ProductId`} value={productId} />}

      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {([["none", emptyLabel], ["upload", "My own photo"], ["product", "A product’s photo"]] as const).map(([m, label]) => (
          <label key={m} className="flex min-h-11 cursor-pointer items-center gap-2">
            <input type="radio" name={`${name}Mode`} value={m} checked={mode === m}
              onChange={() => setMode(m)} className="accent-[var(--color-ink)]" />
            {label}
          </label>
        ))}
      </div>

      {mode === "upload" && (
        <div className="mt-4">
          <ImageInput label="Upload" removable={false} currentUrl={initial?.kind === "upload" ? uploadUrl : null}
            onChange={(img) => { setHasNew(Boolean(img)); onImage(img); }} onRemoveChange={() => {}} />
        </div>
      )}

      {mode === "product" && (
        <div className="mt-4 flex items-end gap-4">
          <span className="relative aspect-[4/5] w-20 shrink-0 overflow-hidden border border-line bg-paper-deep">
            {chosen?.thumb && <img src={chosen.thumb} alt="" className="absolute inset-0 size-full object-cover" />}
          </span>
          <div className="min-w-0 flex-1">
            <label htmlFor={`${name}-product`} className="eyebrow mb-2 block text-[10px]">Product</label>
            <select id={`${name}-product`} value={productId} onChange={(e) => setProductId(e.target.value)}
              className="h-12 w-full border border-line bg-transparent px-3 text-[15px] outline-none focus:border-ink">
              <option value="">Choose a product…</option>
              {withPhotos.map((p) => <option key={p.id} value={p.id}>{p.name}{p.status !== "active" ? " (not live)" : ""}</option>)}
            </select>
            <p className="mt-2 text-xs text-ink-faint">Shows its first photo and links to it.</p>
          </div>
        </div>
      )}
      {error && <p className="mt-3 text-xs text-red-700 dark:text-red-400">{error[0]}</p>}
    </fieldset>
  );
}
