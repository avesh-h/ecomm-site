"use client";

/**
 * Resizes a picked photo IN THE BROWSER to the two sizes the site uses (4:5 crop, WebP):
 * 600×750 and 1200×1500. Free: no image service needed. Returns null sizes if the
 * browser can't encode WebP (older Safari) so the caller can show a helpful message.
 */
export const IMAGE_SIZES = [600, 1200] as const;

export async function resizeTo45Webp(file: File): Promise<Record<(typeof IMAGE_SIZES)[number], Blob>> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file.");
  if (file.size > 20 * 1024 * 1024) throw new Error("That image is larger than 20 MB.");

  const bitmap = await createImageBitmap(file);
  try {
    // Centre-crop to 4:5.
    const targetRatio = 4 / 5;
    let sw = bitmap.width, sh = bitmap.height, sx = 0, sy = 0;
    if (sw / sh > targetRatio) { sw = Math.round(sh * targetRatio); sx = Math.round((bitmap.width - sw) / 2); }
    else { sh = Math.round(sw / targetRatio); sy = Math.round((bitmap.height - sh) / 2); }

    const out = {} as Record<(typeof IMAGE_SIZES)[number], Blob>;
    for (const w of IMAGE_SIZES) {
      const h = Math.round((w * 5) / 4);
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Your browser couldn't process the image.");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, w, h);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.8));
      if (!blob || blob.type !== "image/webp") {
        throw new Error("This browser can't create WebP images. Please upload using Chrome, Edge or Firefox.");
      }
      out[w] = blob;
    }
    return out;
  } finally {
    bitmap.close();
  }
}
