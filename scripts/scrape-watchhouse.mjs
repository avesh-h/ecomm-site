/**
 * TRIAL: copies the first N products of the friend's CartPe store (watchhouse11) into
 * imports/watchhouse11/ — products.json + photos/<SKU>-1.jpg, -2.jpg (max 2 photos each).
 * Reads the pages like a normal visitor (no hidden APIs), slowly, so the site isn't overloaded.
 *
 *   node scripts/scrape-watchhouse.mjs 20
 *
 * Then add them to the hidden demo category: npm run import:products (scripts/import-products.mjs).
 * Every run writes a log to imports/watchhouse11/logs/<date-time>-scrape.log, and each product
 * keeps the time it was copied ("scrapedAt") in products.json. The imports/ folder is in .gitignore.
 */
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const BASE = "https://watchhouse11.cartpe.shop";
const N = Math.min(Number(process.argv[2] ?? 20), 200);
const OUT = "imports/watchhouse11";
const PAUSE = 2000; // ms between pages — be gentle
fs.mkdirSync(path.join(OUT, "photos"), { recursive: true });
fs.mkdirSync(path.join(OUT, "logs"), { recursive: true });

// Log: every line goes to the screen AND to a dated file, with the time.
const LOG = path.join(OUT, "logs", `${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}-scrape.log`);
const log = (line) => {
  console.log(line);
  fs.appendFileSync(LOG, `${new Date().toISOString()}  ${line}\n`);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ channel: process.env.CI ? undefined : "chrome" });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
// Resumes: products already copied (from an earlier run) are kept and skipped.
const saved = path.join(OUT, "products.json");
const products = fs.existsSync(saved) ? JSON.parse(fs.readFileSync(saved, "utf8")) : [];
const before = products.length;
log(`Start: target ${N} products, ${before} already copied, from ${BASE}`);

async function openList(index) {
  await page.goto(`${BASE}/shop`, { waitUntil: "networkidle" });
  const cards = page.locator('img[src*="/images/gallery_sm/"]');
  await cards.first().waitFor({ timeout: 30_000 });
  while ((await cards.count()) <= index) {
    const more = page.getByText("Load More Product");
    // The button can appear late on a slow page: wait for it before giving up.
    if (!(await more.waitFor({ timeout: 15_000 }).then(() => true, () => false))) throw new Error(`only ${await cards.count()} products listed`);
    await more.scrollIntoViewIfNeeded();
    await more.click();
    await sleep(PAUSE);
  }
  return cards.nth(index);
}

// Walk the list until N products are copied (a few extra tries for pages that fail).
for (let i = 0; products.length < N && i < N + 40; i++) {
  try {
    const card = await openList(i);
    await card.click();
    await page.waitForURL(/\/product-detail\//, { timeout: 30_000 });
    await page.waitForLoadState("networkidle");
    await page.getByText(/WH-[A-Z]+\d+/).first().waitFor({ timeout: 20_000 }); // slow pages
    await sleep(1000);
    const text = await page.locator("body").innerText();
    const m = text.match(/\n([^\n]+?)\s*(WH-[A-Z]+\d+)\s*\n\s*₹\s?([\d,]+)/);
    if (!m) throw new Error("name/price not found");
    const [, name, sku, price] = m;
    if (products.some((p) => p.sku === sku)) { await sleep(PAUSE); continue; } // already copied
    // Main gallery photos (large), first 2, at full size.
    const big = await page.$$eval('img[src*="/images/gallery_lg/"]', (is) => [...new Set(is.map((x) => x.src))]);
    const photos = [];
    for (const [k, src] of big.slice(0, 2).entries()) {
      const full = src.replace("/gallery_lg/", "/gallery/");
      const res = await fetch(full);
      if (!res.ok) continue;
      const file = `${sku}-${k + 1}${path.extname(new URL(full).pathname) || ".jpg"}`;
      fs.writeFileSync(path.join(OUT, "photos", file), Buffer.from(await res.arrayBuffer()));
      photos.push(file);
    }
    products.push({ sku, name: name.trim(), price: Number(price.replace(/,/g, "")), url: page.url(), photos, scrapedAt: new Date().toISOString() });
    fs.writeFileSync(saved, JSON.stringify(products, null, 2)); // save as we go (safe to stop)
    log(`✓ ${products.length}/${N} ${sku} ₹${price} ${name.trim()} (${photos.length} photos)`);
  } catch (e) {
    log(`✗ list item ${i + 1}: ${e.message}`);
  }
  await sleep(PAUSE);
}

fs.writeFileSync(path.join(OUT, "products.json"), JSON.stringify(products, null, 2));
log(`Done: ${products.length - before} new this run, ${products.length} in total → ${OUT}/products.json`);
await browser.close();
