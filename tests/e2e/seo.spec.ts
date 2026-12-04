import { expect, test } from "@playwright/test";
import { state } from "./support/db";

/** SEO: structured data (JSON-LD), sitemap and share previews. */

const jsonLd = async (page: import("@playwright/test").Page) =>
  (await page.locator('script[type="application/ld+json"]').allTextContents()).flatMap((t) => {
    const d = JSON.parse(t);
    return Array.isArray(d) ? d : [d];
  });

test("product page: breadcrumbs + product with an INR price, and a share photo", async ({ page }) => {
  const p = state().storefrontProduct;
  await page.goto(`/p/${p.slug}`);
  const data = await jsonLd(page);
  const crumbs = data.find((d) => d["@type"] === "BreadcrumbList");
  expect(crumbs.itemListElement.at(-1)).toMatchObject({ name: p.name });
  const product = data.find((d) => d["@type"] === "Product");
  expect(product).toMatchObject({ name: p.name });
  expect(product.offers.priceCurrency).toBe("INR");
  expect(product.image.length).toBeGreaterThan(0);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /-1200\.webp$/);
});

test("home page: organisation + site search box", async ({ page }) => {
  await page.goto("/");
  const types = (await jsonLd(page)).map((d) => d["@type"]);
  expect(types).toEqual(expect.arrayContaining(["Organization", "WebSite"]));
});

test("sitemap lists live products and nothing private", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).toContain(`/p/${state().storefrontProduct.slug}</loc>`);
  expect(xml).not.toContain("/admin");
  expect(xml).not.toContain("/search");
});
