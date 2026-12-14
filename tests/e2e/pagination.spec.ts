import { expect, test } from "@playwright/test";
import { admin } from "./support/db";

/** Category pages show 24 pieces at a time with numbered pages (D38). */
test.describe.configure({ mode: "serial" });

const slug = "test-paging";
const COUNT = 30;
const name = (i: number) => `TEST Paging Piece ${String(i).padStart(2, "0")}`;

test.beforeAll(async () => {
  const cat = await admin().from("categories").insert({ name: "TEST Paging", slug }).select("id").single();
  if (cat.error) throw cat.error;
  // Piece 01 is the newest, so it comes first; piece 30 is the oldest (last page).
  const now = Date.now();
  const { error } = await admin().from("products").insert(
    Array.from({ length: COUNT }, (_, k) => ({
      name: name(k + 1), slug: `test-paging-piece-${k + 1}`, primary_category_id: cat.data.id,
      price_mode: "show", price_paise: 100000, status: "active",
      created_at: new Date(now - k * 60_000).toISOString(),
    })),
  );
  if (error) throw error;
});

test.afterAll(async () => {
  await admin().from("products").delete().like("slug", "test-paging-piece-%");
  await admin().from("categories").delete().eq("slug", slug);
});

const cards = (page: import("@playwright/test").Page) => page.locator('main a[href^="/p/test-paging-piece-"]');

test("page 1 shows 24 newest pieces and a pager", async ({ page }) => {
  await page.goto(`/c/${slug}`);
  await expect(page.getByText(`Showing 1–24 of ${COUNT} pieces`)).toBeVisible();
  await expect(cards(page).filter({ hasText: "TEST Paging" })).toHaveCount(24);
  await expect(page.getByText(name(1))).toBeVisible();
  await expect(page.getByText(name(25))).toHaveCount(0);
  await expect(page).toHaveTitle(/^TEST Paging/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/c/${slug}$`));

  const pager = page.getByRole("navigation", { name: "TEST Paging pages" });
  await expect(pager).toBeVisible();
  await pager.getByRole("link", { name: /Next/ }).click();
  await expect(page).toHaveURL(new RegExp(`/c/${slug}/page/2$`));
});

test("page 2 shows the rest with its own title and canonical", async ({ page }) => {
  await page.goto(`/c/${slug}/page/2`);
  await expect(page.getByText(`Showing 25–${COUNT} of ${COUNT} pieces`)).toBeVisible();
  await expect(cards(page).filter({ hasText: "TEST Paging" })).toHaveCount(COUNT - 24);
  await expect(page.getByText(name(30))).toBeVisible();
  await expect(page).toHaveTitle(/TEST Paging — Page 2/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/c/${slug}/page/2$`));
  await expect(page.getByRole("navigation", { name: "TEST Paging pages" }).getByRole("link", { name: /Next/ })).toHaveCount(0);
});

test("bad page addresses: /page/1 redirects, too far or junk is 404", async ({ page, request }) => {
  await page.goto(`/c/${slug}/page/1`);
  await expect(page).toHaveURL(new RegExp(`/c/${slug}$`));
  for (const bad of ["page/3", "page/99", "page/0", "page/01", "page/abc", "page"]) {
    const res = await request.get(`/c/${slug}/${bad}`, { maxRedirects: 0 });
    expect(res.status(), bad).toBe(404);
  }
});

test("sitemap lists page 2", async ({ request }) => {
  // The sitemap is cached for an hour in production builds; in dev it's fresh.
  test.skip(!!process.env.E2E_BASE_URL, "sitemap is cached on preview builds");
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).toContain(`/c/${slug}/page/2</loc>`);
  expect(xml).not.toContain(`/c/${slug}/page/3</loc>`);
});
