import path from "node:path";
import { expect, test } from "@playwright/test";
import { FIXTURES, admin, state } from "./support/db";
import { asAdmin, asViewer } from "./support/fixtures";

/** D35 — Admin → Home page: add, edit, reorder, hide and delete sections; the website follows. */
test.describe.configure({ mode: "serial" });

const HEADING = "TEST Winter special";
const sectionByHeading = async (heading: string) =>
  (await admin().from("home_sections").select("id, sort_order, is_visible, content").eq("content->>heading", heading).maybeSingle()).data;

test.afterAll(async () => {
  const { data } = await admin().from("home_sections").select("id, type, content");
  for (const s of data ?? []) if (s.type !== "hero" && JSON.stringify(s.content).includes("TEST ")) await admin().from("home_sections").delete().eq("id", s.id);
});

test.describe("admin", () => {
  test.use({ storageState: asAdmin });

  test("list shows the sections with the hero pinned first (no Delete)", async ({ page }) => {
    await page.goto("/admin");
    await page.getByRole("link", { name: "Content", exact: true }).first().click();
    await page.waitForURL(/\/admin\/content$/);
    await page.locator("main").getByRole("link", { name: /Home page/ }).click();
    await page.waitForURL(/\/admin\/content\/home$/);
    const main = page.locator("main");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText("Home page");
    const first = main.locator("ol > li").first();
    await expect(first).toHaveAttribute("data-section", "hero");
    await expect(first).toContainText("always first");
    await expect(first.getByRole("button", { name: /^Delete/ })).toHaveCount(0);
    await expect(first.getByRole("button", { name: /Move .* up/ })).toHaveCount(0);
  });

  test("add a hand-picked product section → it shows on the website", async ({ page }) => {
    const p = state().storefrontProduct;
    await page.goto("/admin/content/home");
    await page.getByRole("link", { name: /\+ Products/ }).click();
    await page.waitForURL(/\/admin\/content\/home\/new\?type=products/);
    const main = page.locator("main");

    // Required fields + at least one product
    await main.getByRole("button", { name: "Add products section" }).click();
    await expect(main).toContainText("Write a heading");

    await page.getByLabel("Heading", { exact: true }).fill(HEADING);
    await page.getByLabel("Short text (optional)").fill("TEST warm picks for cold days");
    await main.getByRole("button", { name: "Add products section" }).click();
    await expect(main).toContainText("Add at least one product");

    await page.getByLabel("Search products to add").fill(p.name.slice(0, 12));
    await main.getByRole("list", { name: "Matching products" }).getByRole("button", { name: new RegExp(p.name) }).click();
    await expect(main.getByTestId("picked-products")).toContainText(p.name);
    await main.getByRole("button", { name: "Add products section" }).click();

    await page.waitForURL(/\/admin\/content\/home(\?|$)/);
    await expect(page.getByTestId("toast")).toContainText("Saved.");
    await expect(main.locator("ol")).toContainText(HEADING);
    const row = await sectionByHeading(HEADING);
    expect(row?.content).toMatchObject({ source: "picked", limit: 8, text: "TEST warm picks for cold days" });
    const { data: items } = await admin().from("home_section_items").select("product_id").eq("section_id", row!.id);
    expect(items).toEqual([{ product_id: p.id }]);

    await page.goto("/");
    const section = page.getByRole("region", { name: HEADING });
    await expect(section).toBeVisible();
    await expect(section.getByRole("link", { name: new RegExp(p.name) }).first()).toBeVisible();
  });

  test("move it with the arrows, hide it, show it again", async ({ page }) => {
    await page.goto("/admin/content/home");
    const main = page.locator("main");
    const position = async () => {
      const { data } = await admin().from("home_sections").select("id, content").order("sort_order").order("created_at");
      return (data ?? []).findIndex((s) => (s.content as { heading?: string }).heading === HEADING);
    };
    const before = await position();
    const up = main.getByRole("button", { name: `Move “${HEADING}” up` });
    await expect(up).toBeEnabled(); // page code loaded
    await up.click();
    await expect(page.getByTestId("toast")).toContainText("Order saved.");
    expect(await position()).toBe(before - 1);

    // Drag & drop (computer): drag its ⠿ handle onto the second row (just below the hero).
    const rows = main.locator("ol > li");
    const mine = rows.filter({ hasText: HEADING });
    await mine.locator("[draggable=true]").dragTo(rows.nth(1));
    await expect(page.getByTestId("toast").last()).toContainText("Order saved.");
    await expect.poll(position).toBe(1);
    await expect(rows.nth(1)).toContainText(HEADING);

    await main.getByRole("button", { name: `Hide “${HEADING}”` }).click();
    await expect(page.getByTestId("toast")).toContainText("Section hidden");
    expect((await sectionByHeading(HEADING))?.is_visible).toBe(false);
    await page.goto("/");
    await expect(page.getByRole("region", { name: HEADING })).toHaveCount(0);

    await page.goto("/admin/content/home");
    await main.getByRole("button", { name: `Show “${HEADING}”` }).click();
    await expect(page.getByTestId("toast")).toContainText("Section is now shown");
  });

  test("edit: switch to automatic (newest) and rename; bad links are refused", async ({ page }) => {
    const row = (await sectionByHeading(HEADING))!;
    await page.goto(`/admin/content/home/${row.id}`);
    const main = page.locator("main");
    await page.getByLabel("Heading", { exact: true }).fill(`${HEADING} 2`);
    await main.getByLabel(/Newest products/).check();
    await page.getByLabel("Show at most").fill("4");
    await main.getByRole("button", { name: "Save changes" }).click();
    await page.waitForURL(/\/admin\/content\/home(\?|$)/);
    const saved = await sectionByHeading(`${HEADING} 2`);
    expect(saved?.content).toMatchObject({ source: "newest", limit: 4 });
    await page.goto("/");
    await expect(page.getByRole("region", { name: `${HEADING} 2` }).locator("a[href^='/p/']").first()).toBeVisible();

    // A spotlight with an unsafe link is refused with a clear message.
    await page.goto("/admin/content/home/new?type=spotlight");
    await page.getByLabel("Heading", { exact: true }).fill("TEST Spotlight");
    await page.locator('input[name="buttonHref"]').fill("javascript:alert(1)");
    await page.locator('input[name="buttonLabel"]').fill("View");
    await main.getByRole("button", { name: "Add spotlight section" }).click();
    await expect(main).toContainText("Use a page on this site");
    await page.locator('input[name="buttonHref"]').fill("/c/test-nothing");
    await main.getByRole("button", { name: "Add spotlight section" }).click();
    await page.waitForURL(/\/admin\/content\/home(\?|$)/);
    await expect(main.locator("ol")).toContainText("TEST Spotlight");
  });

  test("spotlight with my own photo + a product's photo; deleting it removes the uploaded files", async ({ page }) => {
    const p = state().storefrontProduct;
    await page.goto("/admin/content/home/new?type=spotlight");
    const main = page.locator("main");
    await page.getByLabel("Heading", { exact: true }).fill("TEST Photo spotlight");
    const slot1 = main.locator("fieldset", { hasText: "Photo 1" });
    await slot1.getByLabel("My own photo").check();
    await slot1.locator("input[type=file]").setInputFiles(path.join(FIXTURES, "photo.jpg"));
    await expect(slot1.getByRole("img", { name: "Upload preview" })).toBeVisible({ timeout: 20_000 });
    const slot2 = main.locator("fieldset", { hasText: "Photo 2" });
    await slot2.getByLabel("A product’s photo").check();
    await slot2.getByRole("combobox", { name: "Product" }).selectOption({ label: p.name });
    await main.getByRole("button", { name: "Add spotlight section" }).click();
    await page.waitForURL(/\/admin\/content\/home(\?|$)/, { timeout: 30_000 });

    const row = (await sectionByHeading("TEST Photo spotlight"))!;
    const photos = (row.content as { photos: ({ kind: string; path?: string; productId?: string } | null)[] }).photos;
    expect(photos[0]).toMatchObject({ kind: "upload" });
    expect(photos[1]).toEqual({ kind: "product", productId: p.id });
    const base = photos[0]!.path!;
    const folder = await admin().storage.from("product-images").list("home", { search: base.slice(5) });
    expect(folder.data?.length).toBe(3); // 600 / 900 / 1200

    await page.goto("/");
    const spot = page.locator("section", { has: page.getByRole("heading", { name: "TEST Photo spotlight" }) });
    await expect(spot.locator(`img[src*="${base.slice(5)}"]`)).toBeVisible();
    await expect(spot.locator(`a[href="/p/${p.slug}"]`)).toBeVisible();

    await page.goto("/admin/content/home");
    page.once("dialog", (d) => d.accept());
    await main.getByRole("button", { name: "Delete “TEST Photo spotlight”" }).click();
    await expect(page.getByTestId("toast")).toContainText("Section deleted.");
    const gone = await admin().storage.from("product-images").list("home", { search: base.slice(5) });
    expect(gone.data?.length).toBe(0);
  });

  test("delete removes it from the list and the website", async ({ page }) => {
    await page.goto("/admin/content/home");
    const main = page.locator("main");
    page.on("dialog", (d) => d.accept());
    for (const name of [`${HEADING} 2`, "TEST Spotlight"]) {
      await main.getByRole("button", { name: `Delete “${name}”` }).click();
      await expect(page.getByTestId("toast")).toContainText("Section deleted.");
      await expect(main.locator("ol")).not.toContainText(name);
    }
    expect(await sectionByHeading(`${HEADING} 2`)).toBeNull();
    await page.goto("/");
    await expect(page.getByRole("region", { name: `${HEADING} 2` })).toHaveCount(0);
  });
});

test.describe("viewer", () => {
  test.use({ storageState: asViewer });

  test("cannot open the home page manager", async ({ page }) => {
    await page.goto("/admin/content/home");
    await page.waitForURL(/no-access/);
  });
});
