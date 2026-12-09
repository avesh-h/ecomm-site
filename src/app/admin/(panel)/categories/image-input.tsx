"use client";

/* eslint-disable @next/next/no-img-element -- local previews use blob: URLs */
import { useEffect, useState } from "react";
import { FitToggle } from "@/components/admin/fit-toggle";
import { prepareImage, resizeTo45Webp, type FitMode, type ProcessedImage } from "@/lib/images/resize";

/** Pick a photo → prepared in the browser (4:5 WebP, 600 + 1200 px, size budget) → preview. */
export function ImageInput({
  currentUrl,
  onChange,
  onRemoveChange,
  label = "Cover photo",
  removable = true,
}: {
  label?: string;
  /** false = no "Remove photo" link (the parent offers its own choices). */
  removable?: boolean;
  currentUrl: string | null;
  onChange: (img: ProcessedImage | null) => void;
  onRemoveChange: (remove: boolean) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<FitMode>("fill");
  const [preview, setPreview] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  /** `picked`: a new photo (falls back to "whole product" if too small to fill). Otherwise the user switched framing. */
  async function process(f: File, m: FitMode, picked: boolean) {
    setBusy(true); setError(null);
    try {
      const { image: img, mode: used } = picked ? await prepareImage(f, m) : { image: await resizeTo45Webp(f, m), mode: m };
      setMode(used);
      setPreview(URL.createObjectURL(img[600]));
      setRemoved(false); onRemoveChange(false);
      onChange(img);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that image.");
      if (picked) { setFile(null); setPreview(null); onChange(null); }
    } finally {
      setBusy(false);
    }
  }

  const shown = preview ?? (removed ? null : currentUrl);
  return (
    <div>
      <p className="eyebrow mb-2">{label}</p>
      <div className="flex items-end gap-5">
        <div className="relative aspect-[4/5] w-32 shrink-0 overflow-hidden border border-line bg-paper-deep">
          {shown && <img src={shown} alt={`${label} preview`} className="absolute inset-0 size-full object-cover" />}
          {busy && <span className="absolute inset-0 grid place-items-center bg-paper/70 text-xs">Processing…</span>}
        </div>
        <div className="space-y-3 text-sm">
          <label className="btn btn-ghost min-h-10 cursor-pointer px-4 text-[11px]">
            {shown ? "Replace photo" : "Choose photo"}
            <input type="file" accept="image/*" className="sr-only"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) { setFile(f); void process(f, "fill", true); } }} />
          </label>
          {shown && removable && (
            <button
              type="button"
              className="eyebrow link-quiet block cursor-pointer text-[10px]"
              onClick={() => { setFile(null); setPreview(null); setRemoved(true); onChange(null); onRemoveChange(true); }}
            >
              Remove photo
            </button>
          )}
        </div>
      </div>
      {file && (
        <FitToggle className="mt-3" value={mode} disabled={busy}
          onChange={(m) => void process(file, m, false)} />
      )}
      <p className="mt-3 max-w-72 text-xs text-ink-faint">
        Any photo at least 1000 px wide works. It’s shaped to 4:5 and made light for fast loading automatically.
      </p>
      {error && <p role="alert" className="mt-2 text-xs text-red-700 dark:text-red-400">{error}</p>}
    </div>
  );
}
