/**
 * Adds any missing in-between photo size (<base>-900.webp) for every stored photo, made from
 * its 1200 px file. Safe to run any time: it only ADDS missing files, never changes or deletes.
 *
 *   npm run images:backfill
 *
 * Needs .env.local (Supabase URL + SECRET key). Runs on this laptop only.
 */
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const BUCKET = "product-images";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) { console.error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY (.env.local)."); process.exit(1); }
const sb = createClient(url, key, { auth: { persistSession: false } });

const [imgs, cats] = await Promise.all([
  sb.from("product_images").select("storage_path"),
  sb.from("categories").select("image_path").not("image_path", "is", null),
]);
if (imgs.error || cats.error) { console.error("Couldn't read photos:", imgs.error ?? cats.error); process.exit(1); }
const bases = [...new Set([...imgs.data.map((i) => i.storage_path), ...cats.data.map((c) => c.image_path)])];

// Which 900 files already exist (list each folder once).
const existing = new Set();
for (const folder of new Set(bases.map((b) => b.split("/")[0]))) {
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await sb.storage.from(BUCKET).list(folder, { limit: 1000, offset });
    if (error) { console.error(error); process.exit(1); }
    data.forEach((f) => existing.add(`${folder}/${f.name}`));
    if (data.length < 1000) break;
  }
}

let made = 0, skipped = 0, failed = 0;
for (const base of bases) {
  if (existing.has(`${base}-900.webp`)) { skipped++; continue; }
  try {
    const res = await fetch(`${url}/storage/v1/object/public/${BUCKET}/${base}-1200.webp`);
    if (!res.ok) throw new Error(`1200 file missing (${res.status})`);
    let quality = 78, out;
    do { out = await sharp(Buffer.from(await res.clone().arrayBuffer())).resize(900, 1125, { fit: "cover" }).webp({ quality }).toBuffer(); quality -= 8; }
    while (out.length > 200 * 1024 && quality >= 50);
    const up = await sb.storage.from(BUCKET).upload(`${base}-900.webp`, out, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
    if (up.error) throw up.error;
    made++;
  } catch (e) {
    failed++;
    console.error(`✗ ${base}: ${e.message ?? e}`);
  }
}
console.log(`900 px photos — created ${made}, already there ${skipped}, failed ${failed} (of ${bases.length}).`);
process.exit(failed ? 1 : 0);
