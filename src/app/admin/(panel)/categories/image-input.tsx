"use client";

/* eslint-disable @next/next/no-img-element -- local previews use blob: URLs */
import { useEffect, useState } from "react";
import { resizeTo45Webp } from "@/lib/images/resize";

export type ProcessedImage = { 600: Blob; 1200: Blob };

/** Pick a photo → resized in the browser to 4:5 WebP (600 + 1200 px) → shown as a preview. */
export function ImageInput({
  currentUrl,
  onChange,
  onRemoveChange,
}: {
  currentUrl: string | null;
  onChange: (img: ProcessedImage | null) => void;
  onRemoveChange: (remove: boolean) => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true); setError(null);
    try {
      const img = await resizeTo45Webp(file);
      setPreview(URL.createObjectURL(img[600]));
      setRemoved(false); onRemoveChange(false);
      onChange(img);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that image.");
      onChange(null);
    } finally {
      setBusy(false);
    }
  }

  const shown = preview ?? (removed ? null : currentUrl);
  return (
    <div>
      <p className="eyebrow mb-2">Cover photo</p>
      <div className="flex items-end gap-5">
        <div className="relative aspect-[4/5] w-32 shrink-0 overflow-hidden border border-line bg-paper-deep">
          {shown && <img src={shown} alt="Cover preview" className="absolute inset-0 size-full object-cover" />}
          {busy && <span className="absolute inset-0 grid place-items-center bg-paper/70 text-xs">Processing…</span>}
        </div>
        <div className="space-y-3 text-sm">
          <label className="btn btn-ghost min-h-10 cursor-pointer px-4 text-[11px]">
            {shown ? "Replace photo" : "Choose photo"}
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          {shown && (
            <button
              type="button"
              className="eyebrow link-quiet block cursor-pointer text-[10px]"
              onClick={() => { setPreview(null); setRemoved(true); onChange(null); onRemoveChange(true); }}
            >
              Remove photo
            </button>
          )}
          <p className="max-w-56 text-xs text-ink-faint">Any photo works — it’s cropped to 4:5 and resized automatically.</p>
        </div>
      </div>
      {error && <p className="mt-2 text-xs text-red-700 dark:text-red-400">{error}</p>}
    </div>
  );
}
