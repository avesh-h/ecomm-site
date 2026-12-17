import { expect, test } from "@playwright/test";
import { admin, publicClient, state } from "./support/db";
import { asAdmin } from "./support/fixtures";

/**
 * 🔒 Category margins (D42): preview → apply, sub-categories inherit, own margins / typed prices /
 * variant prices are never touched, a "was" price that's no longer higher is removed, an
 * out-of-date preview is refused, and the product form follows the category margin.
 */
test.describe.configure({ mode: "serial" });
test.use({ storageState: asAdmin });

const ids: Record<"follow" | "own" | "typed" | "was", string> = { follow: "", own: "", typed: "", was: "" };

async function product(key: keyof typeof ids, row: Record<string, unknown>, pricing?: Record<string, unknown>) {
  const { data, error } = await admin().from("products").insert({
    slug: `test-margin-${key}`, primary_category_id: state().categories.child, price_mode: "show", status: "draft", ...row,
  }).select("id").single();
  if (error) throw error;
  ids[key] = data.id;
  if (pricing) {
    const r = await admin().from("product_pricing").insert({ product_id: data.id, ...pricing });
    if (r.error) throw r.error;
  }
}

const prices = async () => {
  const { data } = await admin().from("products").select("id, price_paise, compare_at_price_paise").in("id", Object.values(ids));
  const by = new Map((data ?? []).map((r) => [r.id, r]));
  return Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, by.get(id)?.price_paise]));
};
const parentMargin = async () =>
  (await admin().from("category_pricing").select("margin_percent").eq("category_id", state().categories.parent).maybeSingle()).data;
const clearMargins = () => admin().from("category_pricing").delete().in("category_id", [state().categories.parent, state().categories.child]);

test.beforeAll(async () => {
  await clearMargins();
  // Source ₹400 each. "follow" ₹500 · "own" ₹600 (own 50 %) · "typed" ₹700 (no source) · "was" ₹480, was ₹500.
  await product("follow", { name: "TEST Margin Follow", price_paise: 50000 }, { source_price_paise: 40000, margin_percent: 25 });
  await product("own", { name: "TEST Margin Own", price_paise: 60000 }, { source_price_paise: 40000, margin_percent: 50, follows_category: false });
  await product("typed", { name: "TEST Margin Typed", price_paise: 70000 });
  await product("was", { name: "TEST Margin Was", price_paise: 48000, compare_at_price_paise: 50000 }, { source_price_paise: 40000, margin_percent: 20 });
});

test.afterAll(async () => {
  await clearMargins();
  await admin().from("products").delete().in("id", Object.values(ids).filter(Boolean));
});

test("preview then apply a category margin; only followers change", async ({ page }) => {
  await page.goto(`/admin/categories/${state().categories.parent}`);
  const panel = page.locator("#margin");
  await expect(panel).toContainText("No margin set here or above");
  await panel.getByLabel("New margin (%)").fill("30");
  await panel.getByRole("button", { name: "Preview new prices" }).click();

  await expect(panel).toContainText("Preview: 30%");
  const row = (name: string) => panel.getByRole("row").filter({ hasText: name });
  await expect(row("TEST Margin Follow")).toContainText("₹500");
  await expect(row("TEST Margin Follow")).toContainText("₹520"); // ₹400 + 30 %
  await expect(row("TEST Margin Was")).toContainText("“was” price removed");
  await expect(row("TEST Margin Own")).toHaveCount(0);
  await panel.getByText(/^Own margin, not changed/).click();
  await expect(panel.getByRole("link", { name: "TEST Margin Own" })).toBeVisible();
  expect(await parentMargin()).toBeNull(); // nothing saved by a preview

  await panel.getByRole("button", { name: "Apply: change 2 prices" }).click();
  await expect(page.getByTestId("toast")).toContainText("Margin saved and prices updated");
  expect(await parentMargin()).toEqual({ margin_percent: 30 });
  expect(await prices()).toEqual({ follow: 52000, own: 60000, typed: 70000, was: 52000 });
  const was = (await admin().from("products").select("compare_at_price_paise").eq("id", ids.was).single()).data;
  expect(was?.compare_at_price_paise).toBeNull();
  await expect(page.locator("#margin")).toContainText("This category adds 30%");
});

test("a sub-category inherits it, and the list shows it", async ({ page }) => {
  await page.goto(`/admin/categories/${state().categories.child}`);
  await expect(page.locator("#margin")).toContainText("uses 30% from TEST Fabrics");
  await page.goto("/admin/categories");
  await expect(page.getByText(/margin 30% from TEST Fabrics/)).toBeVisible();
  await expect(page.getByText(/· margin 30%$/).first()).toBeVisible();
});

test("the product form follows the category margin, or keeps its own", async ({ page }) => {
  const pricing = async () => (await admin().from("product_pricing").select("margin_percent, follows_category").eq("product_id", ids.follow).single()).data;
  const price = page.getByLabel("Price (₹)", { exact: true });
  const follow = page.getByLabel("Use the category margin");
  const open = async () => { await page.goto(`/admin/products/${ids.follow}`); await page.waitForLoadState("networkidle"); };

  await open();
  await expect(follow).toBeChecked();
  await expect(price).toHaveValue("520");
  await expect(price).toHaveAttribute("readonly", "");
  await expect(page.getByText("30% from TEST Fabrics")).toBeVisible();

  // Own price: untick, type, save → own margin (₹400 → ₹600 = 50 %)
  await follow.uncheck();
  await expect(price).toHaveValue("520");
  await price.fill("600");
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page.getByTestId("toast")).toContainText("Saved");
  expect(await pricing()).toEqual({ margin_percent: 50, follows_category: false });
  expect((await prices()).follow).toBe(60000);

  // Back to the category margin
  await open();
  await follow.check();
  await expect(price).toHaveValue("520");
  await page.getByRole("button", { name: "Save product" }).click();
  await expect(page.getByTestId("toast")).toContainText("Saved");
  expect(await pricing()).toEqual({ margin_percent: 30, follows_category: true });
  expect((await prices()).follow).toBe(52000);
});

test("an out-of-date preview is refused; out-of-step prices can be fixed", async ({ page }) => {
  await page.goto(`/admin/categories/${state().categories.parent}?margin=10`);
  const panel = page.locator("#margin");
  await expect(panel).toContainText("Preview: 10%");
  // Meanwhile, someone changes a price in another tab.
  await admin().from("products").update({ price_paise: 55500 }).eq("id", ids.follow);
  await panel.getByRole("button", { name: /^Apply/ }).click();
  await expect(page.getByTestId("toast")).toContainText("Something changed since the preview");
  expect(await parentMargin()).toEqual({ margin_percent: 30 }); // nothing saved
  expect((await prices()).follow).toBe(55500);

  // Without a preview, the page points out the product that's out of step with 30 %.
  await page.goto(`/admin/categories/${state().categories.parent}`);
  await expect(panel).toContainText("1 product isn’t at 30% yet");
  await panel.getByRole("link", { name: "Review and fix" }).click();
  await panel.getByRole("button", { name: "Apply: change 1 price" }).click();
  await expect(page.getByTestId("toast")).toContainText("Margin saved and prices updated");
  expect((await prices()).follow).toBe(52000);
});

test("clearing the margin keeps prices; margins never reach the public or a viewer", async ({ page }) => {
  await page.goto(`/admin/categories/${state().categories.parent}?margin=`);
  const panel = page.locator("#margin");
  await expect(panel).toContainText("Preview: no margin");
  await panel.getByRole("button", { name: "Save margin" }).click();
  await expect(page.getByTestId("toast")).toContainText("Margin saved. No prices needed to change.");
  expect(await parentMargin()).toBeNull();
  expect(await prices()).toEqual({ follow: 52000, own: 60000, typed: 70000, was: 52000 });

  expect((await publicClient().from("category_pricing").select("*").limit(1)).error).not.toBeNull();
  expect((await publicClient().rpc("apply_category_margin", { p_category: state().categories.parent, p_margin: 1, p_fingerprint: "x" })).error).not.toBeNull();
  const { data } = await publicClient().auth.signInWithPassword({ email: "test-viewer@example.com", password: state().password });
  const viewer = publicClient(data.session!.access_token);
  expect((await viewer.from("category_pricing").select("*")).data ?? []).toHaveLength(0);
  expect((await viewer.rpc("category_margin_changes", { p_category: state().categories.parent, p_margin: 10 })).data ?? []).toHaveLength(0);
});
