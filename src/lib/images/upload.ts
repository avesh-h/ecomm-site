import "server-only";
import { IMAGE_BUCKET } from "@/lib/images/storage";
import type { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * Server-side photo helpers shared by the admin actions (categories, products).
 * The browser has already cropped + resized each photo to two WebP files (600 / 1200 px).
 * Here we re-check the REAL bytes, upload with the user's own session (Storage RLS:
 * catalog roles only), and clean up files that are no longer used.
 */

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
export type ImagePair = [small: File, large: File];

/** Same budget the browser uses (src/lib/images/resize.ts), checked again here. */
const MAX_BYTES = { 600: 120 * 1024, 1200: 300 * 1024 } as const;
const TONE_RE = /^#[0-9a-f]{6}$/;
export const BAD_IMAGE = "A photo couldn't be processed. Please choose another image.";

/** True only for real WebP files (checks the file's bytes, not just its claimed type). */
async function isWebp(file: File) {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const ascii = (a: number, b: number) => String.fromCharCode(...head.slice(a, b));
  return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
}

/**
 * Reads the two sizes of one photo from the form fields `<prefix>600` and `<prefix>1200`
 * (plus its main colour from `<prefix>tone`).
 * Returns {} when no photo was sent, or { error } when the files aren't valid WebP.
 */
export async function readImagePair(
  formData: FormData,
  prefix: string,
): Promise<{ files?: ImagePair; tone?: string | null; error?: string }> {
  const small = formData.get(`${prefix}600`);
  const large = formData.get(`${prefix}1200`);
  if (!(small instanceof File) || !(large instanceof File) || small.size === 0 || large.size === 0) return {};
  for (const [w, f] of [[600, small], [1200, large]] as const) {
    if (f.size > MAX_BYTES[w] || f.type !== "image/webp" || !(await isWebp(f))) return { error: BAD_IMAGE };
  }
  const tone = formData.get(`${prefix}tone`);
  return { files: [small, large], tone: typeof tone === "string" && TONE_RE.test(tone) ? tone : null };
}

/** Uploads both sizes under `<folder>/<random id>` and returns that base path. */
export async function uploadImagePair(supabase: Supabase, folder: "categories" | "products", files: ImagePair) {
  const base = `${folder}/${crypto.randomUUID()}`;
  const uploaded: string[] = [];
  for (const [w, file] of [[600, files[0]], [1200, files[1]]] as const) {
    const path = `${base}-${w}.webp`;
    const { error } = await supabase.storage.from(IMAGE_BUCKET).upload(path, file, {
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) {
      if (uploaded.length) await supabase.storage.from(IMAGE_BUCKET).remove(uploaded);
      throw new Error(error.message);
    }
    uploaded.push(path);
  }
  return base;
}

/** Deletes both sizes of each given base path (ignores nulls). */
export async function removeImagePairs(supabase: Supabase, bases: (string | null | undefined)[]) {
  const paths = bases.filter((b): b is string => Boolean(b)).flatMap((b) => [`${b}-600.webp`, `${b}-1200.webp`]);
  if (paths.length) await supabase.storage.from(IMAGE_BUCKET).remove(paths);
}
