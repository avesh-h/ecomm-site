import { expect, test, type Page } from "@playwright/test";
import { admin, state } from "./support/db";
import { asAdmin } from "./support/fixtures";

/** Products part C: variants, stock tracking, SEO with Google preview, scheduled publishing. */
test.describe.configure({ mode: "serial" });

const slug = "test-variant-kurta";
let productId = "";

test.beforeAll(async () => {
  const { data, error } = await admin().from("products").insert({
    name: "TEST Variant Kurta", slug, primary_category_id: state().categories.child,
    price_mode: "show", price_paise: 199900, status: "active", short_description: "TEST kurta short description",
  }).select("id").single();
  if (error) throw error;
  productId = data.id;
  // A live product needs a photo: reuse the storefront fixture's photo files.
  const { data: photo } = await admin().from("product_images").select("storage_path").eq("product_id", state().storefrontProduct.id).limit(1).single();
  const img = await admin().from("product_images").insert({
    product_id: productId, storage_path: photo!.storage_path, alt: "TEST kurta photo", widths: [600, 900, 1200], width: 1200, height: 1500,
  });
  if (img.error) throw img.error;
});

const variants = async () =>
  ((await admin().from("product_variants").select("options, price_override_paise, availability, stock_qty, status").eq("product_id", productId).order("sort_order")).data ?? []);
const product = async () =>
  (await admin().from("products").select("availability, track_stock, stock_qty, publish_at, seo_title, seo_description").eq("id", productId).single()).data!;

async function save(page: Page) {
  const btn = page.locator("main button[type=submit]").filter({ hasText: /Save product|Saving/ });
  await btn.click();
  await expect(btn).toHaveText("Save product", { timeout: 60_000 });
  await page.waitForLoadState("networkidle");
}

test.describe("admin", () => {
  test.use({ storageState: asAdmin });

  test("builds variants from options, with own prices and an off switch", async ({ page }) => {
    await page.goto(`/admin/products/${productId}`);
    const main = page.locator("main");
    await main.getByRole("button", { name: "Add options like colour or size" }).click();
    await main.getByLabel("Option 1 name").fill("Colour");
    await main.getByLabel("Option 1 values").fill("Ivory, Sage");
    await main.getByRole("button", { name: "Add another option" }).click();
    await main.getByLabel("Option 2 name").fill("Size");
    await main.getByLabel("Option 2 values").fill("S, M");
    await expect(main.getByLabel(/^Price for /)).toHaveCount(4);
    await main.getByLabel("Price for Sage / M").fill("2199");
    await main.getByLabel("Sell Ivory / S").uncheck();
    await save(page);
    await expect(page.getByTestId("toast")).toContainText("Saved.");

    const v = await variants();
    expect(v.map((x) => x.options)).toEqual([
      { Colour: "Ivory", Size: "S" }, { Colour: "Ivory", Size: "M" }, { Colour: "Sage", Size: "S" }, { Colour: "Sage", Size: "M" },
    ]);
    expect(v[0].status).toBe("inactive");
    expect(v[3].price_override_paise).toBe(219900);
    expect(v[1].price_override_paise).toBeNull();
  });

  test("tracks stock per variant; 0 means unavailable; list shows the total", async ({ page }) => {
    await page.goto(`/admin/products/${productId}`);
    const main = page.locator("main");
    await main.getByLabel("Track how many I have").check();
    await expect(main).toContainText("Set the stock for each variant");
    await main.getByLabel("Stock for Ivory / M").fill("0");
    await main.getByLabel("Stock for Sage / S").fill("5");
    await main.getByLabel("Stock for Sage / M").fill("2");
    await save(page);

    const p = await product();
    expect(p.track_stock).toBe(true);
    expect(p.stock_qty).toBe(7); // only combinations on sale count
    const v = await variants();
    expect(v[1].availability).toBe("out_of_stock"); // Ivory / M has 0
    expect(v[2].availability).toBe("in_stock");

    await page.goto("/admin/products?q=TEST%20Variant");
    await expect(main).toContainText("4 variants");
    await expect(main).toContainText("7 in stock");
  });

  test("SEO fields show a live Google preview and are saved", async ({ page }) => {
    await page.goto(`/admin/products/${productId}`);
    const preview = page.getByLabel("Google preview");
    await expect(preview).toContainText("TEST Variant Kurta · Saar"); // falls back to the name
    await expect(preview).toContainText("TEST kurta short description");
    await page.fill("#f-seoTitle", "TEST Ivory Cotton Kurta – Hand Finished");
    await page.fill("#f-seoDescription", "TEST soft cotton kurta in ivory and sage. Ask us on WhatsApp.");
    await expect(preview).toContainText("TEST Ivory Cotton Kurta – Hand Finished · Saar");
    await expect(preview).toContainText("TEST soft cotton kurta in ivory and sage.");
    await save(page);
    const p = await product();
    expect(p.seo_title).toBe("TEST Ivory Cotton Kurta – Hand Finished");
  });
});

test.describe("website", () => {
  test("uses the SEO title/description and offers the variants", async ({ page }) => {
    await page.goto(`/p/${slug}`);
    await expect(page).toHaveTitle("TEST Ivory Cotton Kurta – Hand Finished · Saar");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", "TEST soft cotton kurta in ivory and sage. Ask us on WhatsApp.");
    const main = page.locator("main");
    await main.getByRole("button", { name: "Sage", exact: true }).click();
    await main.getByRole("button", { name: "M", exact: true }).click();
    await expect(main).toContainText("₹2,199");
    await main.getByRole("button", { name: "S", exact: true }).click();
    await expect(main).toContainText("₹1,999");
  });
});

test.describe("scheduling and simple stock", () => {
  test.use({ storageState: asAdmin });

  test("a future 'go live' time hides it from the website until then", async ({ page }) => {
    test.setTimeout(6 * 60_000);
    await page.goto(`/admin/products/${productId}`);
    await page.fill("#f-publishAt", "2099-01-15T10:30");
    await save(page);
    expect((await product()).publish_at).toBe("2099-01-15T05:00:00+00:00"); // 10:30 India time
    await page.goto("/admin/products?q=TEST%20Variant");
    await expect(page.locator("main")).toContainText(/Live 15 Jan/i);
    // Locally this is instant; on Cloudflare cached pages refresh within ~1 minute (decision D22).
    const status = async () => (await page.request.get(`/p/${slug}`)).status();
    await expect.poll(status, { timeout: 150_000, intervals: [3_000, 10_000] }).toBe(404);

    await page.goto(`/admin/products/${productId}`);
    await page.fill("#f-publishAt", "");
    await save(page);
    expect((await product()).publish_at).toBeNull();
    await expect.poll(status, { timeout: 150_000, intervals: [3_000, 10_000] }).toBe(200);
  });

  test("without variants, stock 0 makes the product unavailable", async ({ page }) => {
    test.setTimeout(4 * 60_000);
    await page.goto(`/admin/products/${productId}`);
    const main = page.locator("main");
    await main.getByRole("button", { name: "Remove option 2" }).click();
    await main.getByRole("button", { name: "Remove option 1" }).click();
    await expect(main.getByLabel(/^Price for /)).toHaveCount(0);
    await page.fill("#f-stockQty", "0");
    await save(page);
    expect(await variants()).toHaveLength(0);
    const p = await product();
    expect(p).toMatchObject({ track_stock: true, stock_qty: 0, availability: "out_of_stock" });
    // (On Cloudflare the cached page refreshes within ~1 minute, so keep reloading until it does.)
    await expect.poll(async () => (await (await page.request.get(`/p/${slug}`)).text()).includes("Currently unavailable"),
      { timeout: 150_000, intervals: [3_000, 10_000] }).toBe(true);
  });
});
