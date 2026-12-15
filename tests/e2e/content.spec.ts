import { expect, test, type Page } from "@playwright/test";
import { admin, state } from "./support/db";
import { asAdmin, asViewer } from "./support/fixtures";

/** D39 — Admin → Content: header menu + footer are editable and the website follows. */
test.describe.configure({ mode: "serial" });

let savedFooter: unknown = null;

test.beforeAll(async () => {
  const { data } = await admin().from("site_content").select("content").eq("key", "footer").maybeSingle();
  savedFooter = data?.content ?? null;
});

test.afterAll(async () => {
  await admin().from("menu_items").delete().like("label", "TEST %");
  if (savedFooter) await admin().from("site_content").upsert({ key: "footer", content: savedFooter }, { onConflict: "key" });
});

const headerNav = (page: Page) => page.locator("header").getByRole("navigation", { name: "Main" }).first();
const row = (page: Page, label: string) => page.locator(`li[data-link="${label}"]`);

test.describe("admin", () => {
  test.use({ storageState: asAdmin });

  test("Content in the sidebar opens the hub with Home page, Header menu and Footer", async ({ page }) => {
    await page.goto("/admin");
    await page.getByRole("link", { name: "Content", exact: true }).first().click();
    await page.waitForURL(/\/admin\/content$/);
    const main = page.locator("main");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText("Content");
    for (const name of ["Home page", "Header menu", "Footer"]) await expect(main.getByRole("link", { name: new RegExp(name) })).toBeVisible();
    // Old address still works
    await page.goto("/admin/home");
    await page.waitForURL(/\/admin\/content\/home$/);
  });

  test("header menu: add a custom link, it shows on the website; bad addresses are refused", async ({ page }) => {
    await page.goto("/admin/content/header");
    await page.getByRole("link", { name: "+ Add link" }).click();
    await page.getByLabel("Custom link").check();
    await page.getByLabel("Address").fill("javascript:alert(1)");
    await page.getByLabel("Words to show").fill("TEST Search");
    await page.getByRole("button", { name: "Add link" }).click();
    await expect(page.getByText("Use a page on this site")).toBeVisible();
    await expect(page.getByLabel("Words to show")).toHaveValue("TEST Search"); // typed values kept

    await page.getByLabel("Address").fill("/search");
    await page.getByRole("button", { name: "Add link" }).click();
    await page.waitForURL(/\/admin\/content\/header\?toast=link-saved/);
    await expect(row(page, "TEST Search")).toContainText("Custom link · /search");

    await page.goto("/");
    await expect(headerNav(page).getByRole("link", { name: "TEST Search" })).toHaveAttribute("href", "/search");
  });

  test("header menu: a category link with its own words; move, hide and delete", async ({ page }) => {
    await page.goto("/admin/content/links/new?menu=header");
    await page.getByRole("combobox", { name: "Category" }).selectOption(state().categories.parent);
    await page.getByLabel("Words to show (optional)").fill("TEST Fabrics Menu");
    await page.getByRole("button", { name: "Add link" }).click();
    await page.waitForURL(/toast=link-saved/);
    const r = row(page, "TEST Fabrics Menu");
    await expect(r).toContainText("Category · /c/test-fabrics");

    // It was added last; move it up above "TEST Search"
    const labels = () => page.locator("li[data-link]").evaluateAll((els) => els.map((e) => e.getAttribute("data-link")));
    await r.getByRole("button", { name: "Move TEST Fabrics Menu up" }).click();
    await expect.poll(async () => { const l = await labels(); return l.indexOf("TEST Fabrics Menu") < l.indexOf("TEST Search"); }).toBe(true);

    await page.goto("/");
    await expect(headerNav(page).getByRole("link", { name: "TEST Fabrics Menu" })).toHaveAttribute("href", "/c/test-fabrics");

    await page.goto("/admin/content/header");
    await row(page, "TEST Fabrics Menu").getByRole("button", { name: "Hide TEST Fabrics Menu" }).click();
    await page.waitForURL(/toast=link-hidden/);
    await page.goto("/");
    await expect(headerNav(page).getByRole("link", { name: "TEST Fabrics Menu" })).toHaveCount(0);

    await page.goto("/admin/content/header");
    await row(page, "TEST Fabrics Menu").getByRole("button", { name: "Delete TEST Fabrics Menu" }).click();
    await page.waitForURL(/toast=link-deleted/);
    await expect(row(page, "TEST Fabrics Menu")).toHaveCount(0);
  });

  test("footer: words and a column link are editable", async ({ page }) => {
    await page.goto("/admin/content/footer");
    await page.getByLabel("Bottom right").fill("TEST Made with care");
    await page.getByLabel("Column 1 heading").fill("TEST Shop");
    await page.getByRole("button", { name: "Save footer" }).click();
    await expect(page.getByRole("status")).toContainText("Saved");

    await page.locator("section", { hasText: "Column 2 links" }).getByRole("link", { name: "+ Add link" }).click();
    await page.getByLabel("Custom link").check();
    await page.getByLabel("Address").fill("https://instagram.com/test");
    await page.getByLabel("Words to show").fill("TEST Instagram");
    await page.getByRole("button", { name: "Add link" }).click();
    await page.waitForURL(/\/admin\/content\/footer\?toast=link-saved/);

    await page.goto("/");
    const footer = page.locator("footer");
    await expect(footer).toContainText("TEST Made with care");
    await expect(footer).toContainText("TEST Shop");
    const ig = footer.getByRole("link", { name: "TEST Instagram" });
    await expect(ig).toHaveAttribute("href", "https://instagram.com/test");
    await expect(ig).toHaveAttribute("target", "_blank");
  });
});

test.describe("viewer", () => {
  test.use({ storageState: asViewer });
  test("can't open Content", async ({ page }) => {
    await page.goto("/admin/content/header");
    await page.waitForURL(/no-access/);
  });
});
