"use client";

/**
 * Custom next/image loader (zero cost — no image optimization service).
 * Images are pre-resized to WebP at fixed widths when they are uploaded in the admin
 * (stored in Supabase Storage). Here we just pick the right file.
 *   "…/products/abc" + width 800 → "…/products/abc-900.webp"
 */
export const IMAGE_WIDTHS = [600, 900, 1200] as const;

export default function imageLoader({ src, width }: { src: string; width: number }) {
  const w = IMAGE_WIDTHS.find((size) => size >= width) ?? IMAGE_WIDTHS[IMAGE_WIDTHS.length - 1];
  return `${src}-${w}.webp`;
}
