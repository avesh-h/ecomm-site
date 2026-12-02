import { publicEnv } from "@/lib/env.public";

/** Public Storage bucket for catalogue images (created in the initial migration). */
export const IMAGE_BUCKET = "product-images";

/**
 * Base URL (without "-600.webp") for an image stored as `<path>-600.webp` / `-900.webp` / `-1200.webp`.
 * Pass the result to <Image src=…>; the custom loader (src/lib/images/loader.ts) appends the size.
 */
export function storageImageBase(path: string): string {
  return `${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${IMAGE_BUCKET}/${path}`;
}
