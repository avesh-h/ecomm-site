/**
 * DEMO import: adds the products copied by scripts/scrape-watchhouse.mjs to Supabase, all in
 * ONE HIDDEN category ("Demo Watches", slug test-watches). The category being hidden keeps every
 * product in it off the website, search, home sections and sitemap — even though the products
 * themselves are Active. Never make that category visible.
 *
 *   npm run import:products              → add imports/watchhouse11/products.json
 *   npm run import:products -- --remove  → delete every product in the demo category, its photos and the category
 *
 * - Price = their price + 20% (rounded to ₹10). Source price + margin go into product_pricing
 *   (D37) and their price, link and SKU into the sourcing panel — both private (staff only).
 * - Up to 2 photos each, made like admin uploads: 4:5 WebP at 600/900/1200 px + main colour.
 * - Runs again safely: products already imported (same SKU) are skipped.
 * - Every run writes <dir>/logs/<date-time>-import.log, and each added product gets a row in
 *   <dir>/logs/import-history.csv (when, SKU, name, their price, our price, photos, product id).
 *
 * Needs .env.local (Supabase URL + SECRET key). Runs on this laptop only.
 */
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const REMOVE = process.argv.includes("--remove");
const DIR = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "imports/watchhouse11";
const MARGIN = 1.2;
const BUCKET = "product-images";
const SIZES = [[600, 120], [900, 200], [1200, 300]]; // width, max KB (the bucket's rules)
// Not named "TEST …" on purpose: the browser-test clean-up deletes "TEST" categories and would
// get stuck on this one (it has products). Remove it with --remove instead.
const CATEGORY = { name: "Demo Watches", slug: "test-watches" };

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) { console.error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY (.env.local)."); process.exit(1); }
const sb = createClient(url, key, { auth: { persistSession: false } });

fs.mkdirSync(path.join(DIR, "logs"), { recursive: true });
const LOG = path.join(DIR, "logs", `${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}-${REMOVE ? "remove" : "import"}.log`);
const log = (line) => {
  console.log(line);
  fs.appendFileSync(LOG, `${new Date().toISOString()}  ${line}\n`);
};
const HISTORY = path.join(DIR, "logs", "import-history.csv");
const csv = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
if (!fs.existsSync(HISTORY)) fs.writeFileSync(HISTORY, "imported_at,sku,name,their_price_inr,our_price_inr,photos,product_id,source_url\n");

const slugify = (s) => s.normalize("NFKD").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const fail = (what, error) => { throw new Error(`${what}: ${error.message ?? error}`); };

/** One photo → 3 WebP sizes (4:5, cropped from the centre) + its main colour. */
async function makePhoto(file) {
  const input = fs.readFileSync(file);
  const files = {};
  for (const [w, maxKb] of SIZES) {
    let quality = 82, out;
    do {
      out = await sharp(input).rotate().resize(w, Math.round((w * 5) / 4), { fit: "cover" }).webp({ quality }).toBuffer();
      quality -= 6;
    } while (out.length > maxKb * 1024 && quality >= 40);
    if (out.length > maxKb * 1024) throw new Error(`${path.basename(file)} too big at ${w}px`);
    files[w] = out;
  }
  const { data } = await sharp(input).resize(1, 1).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const tone = "#" + [...data].map((v) => v.toString(16).padStart(2, "0")).join("");
  return { files, tone };
}

// The hidden demo category (made once; always kept hidden).
let { data: cat, error: catErr } = await sb.from("categories").select("id").eq("slug", CATEGORY.slug).is("parent_id", null).maybeSingle();
if (catErr) fail("read category", catErr);

if (REMOVE) {
  if (!cat) { log("Nothing to remove."); process.exit(0); }
  const { data: prods, error } = await sb.from("products").select("id, product_images(storage_path)").eq("primary_category_id", cat.id);
  if (error) fail("read products", error);
  for (const p of prods) {
    const files = p.product_images.flatMap((i) => SIZES.map(([w]) => `${i.storage_path}-${w}.webp`));
    if (files.length) { const r = await sb.storage.from(BUCKET).remove(files); if (r.error) fail("remove photos", r.error); }
    const d = await sb.from("products").delete().eq("id", p.id);
    if (d.error) fail("remove product", d.error);
  }
  const c = await sb.from("categories").delete().eq("id", cat.id);
  if (c.error) fail("remove category", c.error);
  log(`Removed ${prods.length} products (and their photos) and the "${CATEGORY.name}" category.`);
  process.exit(0);
}

if (!cat) {
  ({ data: cat, error: catErr } = await sb.from("categories").insert({ ...CATEGORY, status: "inactive", sort_order: 999 }).select("id").single());
  if (catErr) fail("create category", catErr);
} else {
  const u = await sb.from("categories").update({ name: CATEGORY.name, status: "inactive" }).eq("id", cat.id);
  if (u.error) fail("keep category hidden", u.error);
}

// Products from the first trial were named "TEST …": drop that word.
const { data: old, error: oldErr } = await sb.from("products").select("id, name").eq("primary_category_id", cat.id).like("name", "TEST %");
if (oldErr) fail("read trial products", oldErr);
for (const p of old) {
  const u = await sb.from("products").update({ name: p.name.slice(5), short_description: null }).eq("id", p.id);
  if (u.error) fail("rename", u.error);
}
if (old.length) log(`Renamed ${old.length} earlier products (removed "TEST ").`);

const items = JSON.parse(fs.readFileSync(path.join(DIR, "products.json"), "utf8"));

let added = 0, skipped = 0, failed = 0;
for (const it of items) {
  const slug = `test-${slugify(it.name).slice(0, 90)}-${it.sku.toLowerCase()}`.replace(/-+/g, "-");
  const uploaded = [];
  let productId = null;
  try {
    const { data: exists, error: exErr } = await sb.from("products").select("id").eq("slug", slug).maybeSingle();
    if (exErr) fail("check", exErr);
    if (exists) { skipped++; log(`- ${it.sku} already imported`); continue; }

    const price = Math.round((it.price * MARGIN) / 10) * 10; // ₹, rounded to ₹10
    const name = it.name.slice(0, 160);
    // Active, but hidden by its category (see the top of this file).
    const { data: prod, error } = await sb.from("products").insert({
      name, slug, primary_category_id: cat.id, status: "active",
      price_mode: "show", price_paise: price * 100,
    }).select("id").single();
    if (error) fail("product", error);
    productId = prod.id;

    const src = await sb.from("product_sourcing").insert({
      product_id: productId, source_type: "wholesaler", source_name: "watchhouse11 (CartPe)",
      source_url: it.url, cost_price_paise: it.price * 100, notes: `SKU ${it.sku}. Demo import (hidden category).`,
    });
    if (src.error) fail("sourcing", src.error);
    // D37: source price + margin (our price = products.price_paise).
    const pr = await sb.from("product_pricing").insert({
      product_id: productId, source_price_paise: it.price * 100, margin_percent: Math.round((MARGIN - 1) * 10000) / 100,
    });
    if (pr.error) fail("pricing", pr.error);

    for (const [i, photo] of it.photos.slice(0, 2).entries()) {
      const { files, tone } = await makePhoto(path.join(DIR, "photos", photo));
      const base = `products/${randomUUID()}`;
      for (const [w] of SIZES) {
        const up = await sb.storage.from(BUCKET).upload(`${base}-${w}.webp`, files[w], { contentType: "image/webp", cacheControl: "31536000", upsert: false });
        if (up.error) fail(`upload ${w}px`, up.error);
        uploaded.push(`${base}-${w}.webp`);
      }
      const img = await sb.from("product_images").insert({
        product_id: productId, storage_path: base, widths: [600, 900, 1200], width: 1200, height: 1500,
        alt: it.name.slice(0, 200), sort_order: i, tone,
      });
      if (img.error) fail("photo row", img.error);
    }
    added++;
    log(`✓ ${it.sku}  ₹${it.price} → ₹${price}  ${it.name} (${Math.min(it.photos.length, 2)} photos)`);
    fs.appendFileSync(HISTORY, [new Date().toISOString(), it.sku, it.name, it.price, price, Math.min(it.photos.length, 2), productId, it.url].map(csv).join(",") + "\n");
  } catch (e) {
    failed++;
    log(`✗ ${it.sku}: ${e.message}`);
    // Undo the half-made product so a re-run starts clean.
    if (uploaded.length) await sb.storage.from(BUCKET).remove(uploaded);
    if (productId) await sb.from("products").delete().eq("id", productId);
  }
}
log(`Done: added ${added}, already there ${skipped}, failed ${failed}. All are in the hidden "${CATEGORY.name}" category.`);
process.exit(failed ? 1 : 0);
