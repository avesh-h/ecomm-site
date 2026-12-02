import { expect, test } from "@playwright/test";
import { publicClient, state } from "./support/db";

/** The public website: real data from the database, safe data only, light photos loaded on demand. */

test("product page shows database content with Supabase photos", async ({ page }) => {
  const p = state().storefrontProduct;
  await page.goto(`/p/${p.slug}`);
  await expect(page.locator("h1")).toHaveText(p.name);
  await expect(page.locator("main")).toContainText("₹1,299");
  const firstImg = page.locator("main [data-index='0'] img");
  await expect(firstImg).toHaveAttribute("src", /supabase\.co\/storage\/.+-(600|1200)\.webp/);
  await expect.poll(() => firstImg.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
});

test("category page lists the product (breadcrumb path from the database)", async ({ page }) => {
  await page.goto("/c/test-fabrics/test-lace");
  await expect(page.locator("main")).toContainText(state().storefrontProduct.name);
  await page.goto("/c/test-fabrics"); // parent category includes products of its sub-categories
  await expect(page.locator("main")).toContainText(state().storefrontProduct.name);
});

test("unknown product → 404", async ({ page }) => {
  const res = await page.goto("/p/test-does-not-exist");
  expect(res?.status()).toBe(404);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });

  test("gallery loads 3 photos first, the rest as you swipe", async ({ page }) => {
    await page.goto(`/p/${state().storefrontProduct.slug}`);
    const rendered = () => page.locator("main [data-index] img").count();
    await expect(page.locator("main [data-index]")).toHaveCount(6);
    await expect.poll(rendered).toBe(3);
    const swipe = () => page.locator("main [data-index='0']").evaluate((el) => el.parentElement!.scrollBy({ left: el.clientWidth + 12, behavior: "instant" }));
    await swipe();
    await expect.poll(rendered).toBe(4);
    await swipe();
    await expect.poll(rendered).toBe(5);
  });

  test("pages fit the screen (no sideways scrolling)", async ({ page }) => {
    for (const path of ["/", `/p/${state().storefrontProduct.slug}`, "/c/test-fabrics"]) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true);
    }
  });
});

test("the public can't read private tables, and hidden prices never leave the database", async () => {
  const anon = publicClient();
  for (const table of ["products", "product_sourcing", "staff", "inquiries", "contacts"]) {
    const { error } = await anon.from(table).select("*").limit(1);
    expect(error, `${table} should be blocked`).not.toBeNull();
  }
  const { data } = await anon.from("storefront_products").select("price_mode, price_paise").neq("price_mode", "show");
  for (const row of data ?? []) expect(row.price_paise).toBeNull();
});
