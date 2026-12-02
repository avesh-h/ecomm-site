"use client";

/* eslint-disable @next/next/no-img-element -- previews use blob: URLs and stored files */
import { useEffect, useRef, useState } from "react";
import { FitToggle } from "@/components/admin/fit-toggle";
import { MAX_PHOTOS } from "@/lib/admin/product-options";
import { prepareImage, resizeTo45Webp, type FitMode, type ProcessedImage } from "@/lib/images/resize";

export type PhotoItem = {
  uid: string; // stable key for React
  id?: string; // existing photo (database id)
  key?: string; // new photo (files are sent as photo-<key>-600 / -900 / -1200)
  url: string; // preview
  alt: string;
  blobs?: ProcessedImage; // new photo: the two prepared files + main colour
  file?: File; // new photo: the original, kept so the framing can be changed before saving
  mode?: FitMode;
};

const newKey = () => Math.random().toString(36).slice(2, 12);

/**
 * Photos for a product. The first photo is the cover. Each photo needs a short description
 * (alt text): it helps Google and people using screen readers.
 */
export function PhotoManager({
  initial,
  productName,
  error,
  onChange,
}: {
  initial: PhotoItem[];
  productName: string;
  error?: string;
  onChange: (items: PhotoItem[]) => void;
}) {
  const [items, setItems] = useState(initial);
  const [busy, setBusy] = useState(0);
  const [pickError, setPickError] = useState<string | null>(null);
  const [reframing, setReframing] = useState<string | null>(null);
  const blobUrls = useRef<string[]>([]);

  useEffect(() => () => blobUrls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  function update(next: PhotoItem[]) {
    setItems(next);
    onChange(next);
  }

  async function add(files: FileList | null) {
    if (!files?.length) return;
    setPickError(null);
    const room = MAX_PHOTOS - items.length;
    const list = [...files].slice(0, Math.max(room, 0));
    if (files.length > room) setPickError(`Up to ${MAX_PHOTOS} photos per product.`);
    setBusy(list.length);
    const added: PhotoItem[] = [];
    for (const file of list) {
      try {
        const { image: blobs, mode } = await prepareImage(file, "fill");
        const url = URL.createObjectURL(blobs[600]);
        blobUrls.current.push(url);
        const key = newKey();
        added.push({ uid: key, key, url, alt: "", blobs, file, mode });
      } catch (e) {
        setPickError(e instanceof Error ? e.message : "Couldn't read one of the images.");
      }
      setBusy((b) => b - 1);
    }
    // Functional update: other edits may have happened while photos were processing.
    setItems((cur) => {
      const next = [...cur, ...added].slice(0, MAX_PHOTOS);
      onChange(next);
      return next;
    });
  }

  /** Re-prepare a new photo with the other framing (crop to fill ↔ whole product). */
  async function reframe(item: PhotoItem, mode: FitMode) {
    if (!item.file) return;
    setReframing(item.uid);
    setPickError(null);
    try {
      const blobs = await resizeTo45Webp(item.file, mode);
      const url = URL.createObjectURL(blobs[600]);
      blobUrls.current.push(url);
      setItems((cur) => {
        const next = cur.map((x) => (x.uid === item.uid ? { ...x, blobs, url, mode } : x));
        onChange(next);
        return next;
      });
    } catch (e) {
      setPickError(e instanceof Error ? e.message : "Couldn't change the framing.");
    } finally {
      setReframing(null);
    }
  }

  const move = (i: number, d: -1 | 1) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    update(next);
  };

  return (
    <fieldset className="space-y-4 border-t border-line pt-7">
      <legend className="eyebrow mb-2">Photos</legend>
      <p className="text-xs text-ink-faint">
        The first photo is the cover. Use photos at least 1000 px wide; they’re shaped to 4:5 and made light for fast
        loading automatically. Choose <strong className="font-medium">Whole</strong> for wide items so nothing is cut off. Describe each photo in a few words, for example “{productName || "Gold lace trim"} on a white table”.
      </p>

      {items.length > 0 && (
        <ol className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {items.map((p, i) => (
            <li key={p.uid} className="space-y-2">
              <div className="relative aspect-[4/5] overflow-hidden border border-line bg-paper-deep">
                <img src={p.url} alt="" className="absolute inset-0 size-full object-cover" />
                {i === 0 && <span className="eyebrow absolute left-2 top-2 bg-paper px-2 py-1 text-[9px]">Cover</span>}
                {reframing === p.uid && <span className="absolute inset-0 grid place-items-center bg-paper/70 text-xs">Processing…</span>}
              </div>
              {p.file && (
                <FitToggle className="w-full [&>button]:flex-1" value={p.mode ?? "fill"} disabled={reframing !== null}
                  onChange={(m) => void reframe(p, m)} />
              )}
              <label className="sr-only" htmlFor={`alt-${p.uid}`}>Description of photo {i + 1}</label>
              <input
                id={`alt-${p.uid}`}
                value={p.alt}
                maxLength={200}
                placeholder="Describe this photo"
                aria-invalid={error && p.alt.trim().length < 3 ? true : undefined}
                onChange={(e) => update(items.map((x) => (x.uid === p.uid ? { ...x, alt: e.target.value } : x)))}
                className="h-10 w-full border border-line bg-transparent px-3 text-sm outline-none transition-colors duration-500 focus:border-ink aria-[invalid]:border-red-700"
              />
              <div className="flex items-center justify-between">
                <div className="flex">
                  <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move photo ${i + 1} earlier`}
                    className="grid size-9 place-items-center text-ink-soft hover:text-ink disabled:opacity-25">←</button>
                  <button type="button" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label={`Move photo ${i + 1} later`}
                    className="grid size-9 place-items-center text-ink-soft hover:text-ink disabled:opacity-25">→</button>
                </div>
                <button type="button" onClick={() => update(items.filter((x) => x.uid !== p.uid))}
                  className="eyebrow link-quiet min-h-9 cursor-pointer text-[10px]">Remove</button>
              </div>
            </li>
          ))}
        </ol>
      )}

      {items.length < MAX_PHOTOS && (
        <label className="btn btn-ghost min-h-10 cursor-pointer px-4 text-[11px]">
          {busy > 0 ? `Processing ${busy}…` : items.length ? "Add more photos" : "Add photos"}
          <input type="file" accept="image/*" multiple className="sr-only" disabled={busy > 0}
            onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
        </label>
      )}
      {(error || pickError) && <p role="alert" className="text-xs text-red-700 dark:text-red-400">{error ?? pickError}</p>}
    </fieldset>
  );
}
