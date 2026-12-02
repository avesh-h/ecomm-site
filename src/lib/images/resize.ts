"use client";

/**
 * Prepares a picked photo IN THE BROWSER (free: no image service), so visitors only ever
 * download small, sharp files:
 *   - one shape for everything: 4:5 portrait, at 600×750, 900×1125 and 1200×1500 (WebP)
 *   - "fill": crop to fill the frame (default) · "fit": show the whole product on a soft
 *     background taken from the photo's own edges
 *   - size budget per file (lowers quality step by step until it fits)
 *   - refuses photos too small to look sharp
 *   - returns the photo's main colour, shown while it loads on the website
 */
export const IMAGE_SIZES = [600, 900, 1200] as const;
export type ImageSize = (typeof IMAGE_SIZES)[number];
export type FitMode = "fill" | "fit";

/** Max bytes per saved file. The server checks the same limits (src/lib/images/upload.ts). */
export const IMAGE_BUDGET: Record<ImageSize, number> = { 600: 120 * 1024, 900: 200 * 1024, 1200: 300 * 1024 };

/** The 1200 px file may be enlarged at most this much, otherwise the photo would look blurry. */
const MAX_UPSCALE = 1.2; // → at least 1000 px across the visible part
const QUALITY_STEPS = [0.82, 0.74, 0.66, 0.58, 0.5];

export interface ProcessedImage {
  600: Blob;
  900: Blob;
  1200: Blob;
  /** Main colour, "#rrggbb". */
  tone: string;
}

/** Thrown when a photo is too small to look sharp in the chosen framing. */
export class PhotoTooSmallError extends Error {}

/**
 * Prepares a photo with the preferred framing; if it's too small to FILL the frame
 * (e.g. a very wide photo), falls back to showing the whole product instead of refusing it.
 */
export async function prepareImage(file: File, preferred: FitMode = "fill"): Promise<{ image: ProcessedImage; mode: FitMode }> {
  try {
    return { image: await resizeTo45Webp(file, preferred), mode: preferred };
  } catch (e) {
    if (!(e instanceof PhotoTooSmallError) || preferred === "fit") throw e;
    return { image: await resizeTo45Webp(file, "fit"), mode: "fit" };
  }
}

const hex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

/** Average colour of the whole photo, and of its outer border (used as the "fit" background). */
function sampleColours(bitmap: ImageBitmap) {
  const n = 24;
  const canvas = document.createElement("canvas");
  canvas.width = n; canvas.height = n;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { tone: "#d8d1c4", edge: "#f4f1ea" };
  ctx.drawImage(bitmap, 0, 0, n, n);
  const px = ctx.getImageData(0, 0, n, n).data;
  const all = [0, 0, 0], edge = [0, 0, 0];
  let edgeCount = 0;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      for (let c = 0; c < 3; c++) all[c] += px[i + c];
      if (x === 0 || y === 0 || x === n - 1 || y === n - 1) {
        for (let c = 0; c < 3; c++) edge[c] += px[i + c];
        edgeCount++;
      }
    }
  }
  return {
    tone: hex(all[0] / (n * n), all[1] / (n * n), all[2] / (n * n)),
    edge: hex(edge[0] / edgeCount, edge[1] / edgeCount, edge[2] / edgeCount),
  };
}

async function encode(canvas: HTMLCanvasElement, budget: number): Promise<Blob> {
  for (const q of QUALITY_STEPS) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", q));
    if (!blob || blob.type !== "image/webp") {
      throw new Error("This browser can't create WebP images. Please upload using Chrome, Edge or Firefox.");
    }
    if (blob.size <= budget) return blob;
  }
  throw new Error("This photo is too detailed to make small enough. Please try a different photo.");
}

export async function resizeTo45Webp(file: File, mode: FitMode = "fill"): Promise<ProcessedImage> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file.");
  if (file.size > 25 * 1024 * 1024) throw new Error("That image is larger than 25 MB.");

  const bitmap = await createImageBitmap(file);
  try {
    const W = bitmap.width, H = bitmap.height;
    const ratio = 4 / 5;

    // Source rectangle (fill) or how big the whole photo appears inside the frame (fit).
    let sx = 0, sy = 0, sw = W, sh = H;
    if (mode === "fill") {
      if (W / H > ratio) { sw = Math.round(H * ratio); sx = Math.round((W - sw) / 2); }
      else { sh = Math.round(W / ratio); sy = Math.round((H - sh) / 2); }
    }
    const upscale = mode === "fill" ? 1200 / sw : Math.min(1200 / W, 1500 / H);
    if (upscale > MAX_UPSCALE) {
      throw new PhotoTooSmallError(
        `This photo is too small (${W}×${H}) and would look blurry. Please use a bigger one — at least ${mode === "fill" ? "1000 px across" : "1000 px wide or 1250 px tall"}.`,
      );
    }

    const { tone, edge } = sampleColours(bitmap);
    const out = { tone } as ProcessedImage;
    for (const w of IMAGE_SIZES) {
      const h = Math.round((w * 5) / 4);
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Your browser couldn't process the image.");
      ctx.imageSmoothingQuality = "high";
      if (mode === "fill") {
        ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, w, h);
      } else {
        // Whole product, centred, with a little breathing room, on its own edge colour.
        const scale = Math.min(w / W, h / H) * 0.92;
        const dw = W * scale, dh = H * scale;
        ctx.fillStyle = edge;
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(bitmap, (w - dw) / 2, (h - dh) / 2, dw, dh);
      }
      out[w] = await encode(canvas, IMAGE_BUDGET[w]);
    }
    return out;
  } finally {
    bitmap.close();
  }
}
