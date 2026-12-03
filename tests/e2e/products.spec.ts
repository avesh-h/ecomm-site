import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { FIXTURES, admin, state, storageUrl } from "./support/db";
import { asAdmin } from "./support/fixtures";

/** Products admin: create → validate → edit → list → delete. Steps share one product, so they run in order. */
test.describe.configure({ mode: "serial" });
test.use({ storageState: asAdmin });

const photo = path.join(FIXTURES, "photo.jpg");
let productId = "";

async function save(page: Page) {
  const btn = page.locator("main button[type=submit]").filter({ hasText: /Save product|Saving/ });
  await btn.click();
  await expect(btn).toHaveText("Save product", { timeout: 60_000 });
  await page.waitForLoadState("networkidle");
}
const loadProduct = async () =>
  (await admin().from("products").select("*, product_images(*), product_categories(category_id)").eq("id", productId).single()).data;
const fileStatus = async (base: string) => (await fetch(storageUrl(`${base}-600.webp`), { method: "HEAD" })).status;

test("shows every missing field at once", async ({ page }) => {
  await page.goto("/admin/products/new");
  await page.fill("#f-name", "TEST Gold Lace Trim");
  await expect(page.locator("#f-slug")).toHaveValue("test-gold-lace-trim");
  await page.selectOption("#f-status", "active");
  await page.click("main button[type=submit]");
  const main = page.locator("main");
  await expect(main).toContainText("Choose a category");
  await expect(main).toContainText("Enter a price");
  await expect(main).toContainText("Add at least one photo");
});

test("creates a live product with photos", async ({ page }) => {
  const { categories } = state();
  await page.goto("/admin/products/new");
  const main = page.locator("main");
  await page.fill("#f-name", "TEST Gold Lace Trim");
  await page.selectOption("#f-primaryCategoryId", categories.child);
  await page.check(`input[name=extraCategoryIds][value="${categories.parent}"]`);
  await page.fill("#f-price", "1,499.50");
  await page.fill("#f-compareAtPrice", "1999");
  await page.selectOption("#f-status", "active");
  await page.setInputFiles("main input[type=file]", [photo, photo]);
  await expect(main.locator("ol li")).toHaveCount(2, { timeout: 30_000 });
  await expect(main.locator("ol li").first()).toContainText(/cover/i);

  await page.click("main button[type=submit]");
  await expect(main).toContainText("Describe each photo");
  await main.locator("ol li input").nth(0).fill("TEST first photo");
  await main.locator("ol li input").nth(1).fill("TEST second photo");
  await page.click("main button[type=submit]");
  await page.waitForURL(/\/admin\/products\/[0-9a-f-]{36}\?toast=saved/, { timeout: 60_000 });
  productId = page.url().match(/products\/([0-9a-f-]{36})/)![1];

  const p = await loadProduct();
  expect(p.price_paise).toBe(149950);
  expect(p.compare_at_price_paise).toBe(199900);
  expect(p.status).toBe("active");
  expect(p.product_categories).toHaveLength(2);
  expect(p.product_images).toHaveLength(2);
  for (const i of p.product_images) {
    expect(i.tone).toMatch(/^#[0-9a-f]{6}$/);
    expect(await fileStatus(i.storage_path)).toBe(200);
  }
  await expect(page.locator("#f-price")).toHaveValue("1499.50");
});

test("edits: reorder and remove photos, change link, drop a category", async ({ page }) => {
  const { categories } = state();
  const before = await loadProduct();
  const [first, second] = before.product_images.toSorted((a: { sort_order: number }, b: { sort_order: number }) => a.sort_order - b.sort_order);
  await page.goto(`/admin/products/${productId}`);
  const main = page.locator("main");
  await main.getByRole("button", { name: "Move photo 2 earlier" }).click();
  await expect(main.locator("ol li input").first()).toHaveValue("TEST second photo");
  await main.locator("ol li").nth(1).getByRole("button", { name: "Remove" }).click();
  await page.fill("#f-slug", "test-gold-lace");
  await page.uncheck(`input[name=extraCategoryIds][value="${categories.parent}"]`);
  await save(page);

  const p = await loadProduct();
  expect(p.slug).toBe("test-gold-lace");
  expect(p.product_images).toHaveLength(1);
  expect(p.product_images[0].storage_path).toBe(second.storage_path);
  expect(await fileStatus(first.storage_path)).not.toBe(200); // removed photo's files are deleted
  expect(p.product_categories).toEqual([{ category_id: categories.child }]);
  const { data: redirect } = await admin().from("redirects").select("to_path").eq("from_path", "/p/test-gold-lace-trim").single();
  expect(redirect?.to_path).toBe("/p/test-gold-lace"); // old link keeps working
});

test("price rules: shown price is required, 'on request' needs none", async ({ page }) => {
  await page.goto(`/admin/products/${productId}`);
  await page.fill("#f-price", "");
  await page.fill("#f-compareAtPrice", "");
  await save(page);
  await expect(page.locator("main")).toContainText("Enter a price");
  await page.selectOption("#f-priceMode", "on_request");
  await save(page);
  const p = await loadProduct();
  expect(p.price_mode).toBe("on_request");
  expect(p.price_paise).toBeNull();
});

test("list: search, filters and quick hide", async ({ page }) => {
  const { categories } = state();
  const main = page.locator("main");
  await page.goto("/admin/products?q=TEST%20Gold");
  await expect(main).toContainText("TEST Gold Lace Trim");
  await page.goto("/admin/products?q=zzzz-nothing");
  await expect(main).toContainText("No products match");
  await page.goto(`/admin/products?category=${categories.parent}`); // parent includes sub-categories
  await expect(main).toContainText("TEST Gold Lace Trim");
  await page.goto("/admin/products?status=draft&q=TEST%20Gold");
  await expect(main).not.toContainText("TEST Gold Lace Trim");

  await page.goto("/admin/products?q=TEST%20Gold");
  await main.getByRole("button", { name: "Hide: TEST Gold Lace Trim" }).click();
  await expect(main.getByRole("button", { name: "Make live: TEST Gold Lace Trim" })).toBeVisible();
  expect((await loadProduct()).status).toBe("inactive");
  expect(page.url()).toContain("q=TEST");
});

test("a category that still has products can't be deleted", async ({ page }) => {
  await page.goto(`/admin/categories/${state().categories.child}`);
  page.once("dialog", (d) => d.accept());
  await page.locator("main").getByRole("button", { name: "Delete category" }).click();
  await expect(page.locator("main")).toContainText(/still has \d+ products?/);
});

test("deleting a product removes it and its photo files", async ({ page }) => {
  const { product_images } = await loadProduct();
  await page.goto(`/admin/products/${productId}`);
  page.once("dialog", (d) => d.accept());
  await page.locator("main").getByRole("button", { name: "Delete product" }).click();
  await page.waitForURL(/toast=product-deleted/);
  expect((await admin().from("products").select("id").eq("id", productId).maybeSingle()).data).toBeNull();
  for (const i of product_images) expect(await fileStatus(i.storage_path)).not.toBe(200);
});
