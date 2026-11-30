"use client";

/**
 * Custom next/image loader (zero cost — no image optimization service).
 * Images are pre-resized to WebP at fixed widths when they are added (demo files in
 * /public/demo now; admin uploads in Phase 2). Here we just pick the right file.
 *   "/demo/lace-trim-1" + width 900 → "/demo/lace-trim-1-1200.webp"
 */
export const IMAGE_WIDTHS = [600, 1200] as const;

export default function imageLoader({ src, width }: { src: string; width: number }) {
  const w = IMAGE_WIDTHS.find((size) => size >= width) ?? IMAGE_WIDTHS[IMAGE_WIDTHS.length - 1];
  return `${src}-${w}.webp`;
}
