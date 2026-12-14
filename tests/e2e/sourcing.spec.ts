import { expect, test } from "@playwright/test";
import { admin, publicClient, state } from "./support/db";
import { asAdmin } from "./support/fixtures";

/** 🔒 Private sourcing panel + source price / margin (D37): add / validate / margin / edit / delete, and it never leaks. */
test.describe.configure({ mode: "serial" });
test.use({ storageState: asAdmin });

let productId = "";
let pricingId = "";
const slug = "test-sourcing-product";

test.beforeAll(async () => {
  const { data, error } = await admin().from("products").insert({
    name: "TEST Sourcing Product", slug, primary_category_id: state().categories.child,
    price_mode: "show", price_paise: 100000, status: "active", // selling price ₹1,000
  }).select("id").single();
  if (error) throw error;
  productId = data.id;
  // A draft (so it can be saved without photos) for the source price / margin test.
  const p2 = await admin().from("products").insert({
    name: "TEST Pricing Product", slug: "test-pricing-product", primary_category_id: state().categories.child,
    price_mode: "show", price_paise: 50000, status: "draft",
  }).select("id").single();
  if (p2.error) throw p2.error;
  pricingId = p2.data.id;
});

const sourceRow = async () =>
  (await admin().from("product_sourcing").select("*").eq("product_id", productId)).data ?? [];

test("adds a source with validation, tidy link/phone and margin", async ({ page }) => {
  await page.goto(`/admin/products/${productId}`);
  const panel = page.locator("section", { hasText: "Sourcing · private" });
  await expect(panel).toContainText("No source yet");
  await panel.getByRole("button", { name: "Add a source" }).click();

  // Nothing filled in + a bad phone → clear messages
  await panel.getByLabel("Contact phone (optional)").fill("123");
  await panel.getByRole("button", { name: "Save source" }).click();
  await expect(panel).toContainText("Add a shop / seller name or a link");
  await expect(panel).toContainText("Enter a phone number like");

  await panel.getByLabel("Bought from").selectOption("amazon");
  await panel.getByLabel("Shop / seller name").fill("TEST Seller");
  await panel.getByLabel("Link (optional)").fill("amazon.in/dp/TEST123");
  await panel.getByLabel("Contact phone (optional)").fill("98123 45678");
  await panel.getByLabel("Cost price ₹ (optional)").fill("600");
  await panel.getByLabel("Notes (optional)").fill("TEST note: minimum 10 pieces");
  await panel.getByRole("button", { name: "Save source" }).click();

  await expect(panel).toContainText("TEST Seller");
  await expect(panel).toContainText("amazon.in ↗");
  await expect(panel).toContainText("+91 98123 45678");
  await expect(panel).toContainText("Cost ₹600 · margin ₹400 (67%)");
  await expect(panel.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", "https://wa.me/919812345678");

  const [row] = await sourceRow();
  expect(row).toMatchObject({
    source_type: "amazon", source_name: "TEST Seller", source_url: "https://amazon.in/dp/TEST123",
    contact_phone: "+919812345678", cost_price_paise: 60000,
  });
});

test("editing the cost shows a loss in red", async ({ page }) => {
  await page.goto(`/admin/products/${productId}`);
  const panel = page.locator("section", { hasText: "Sourcing · private" });
  await panel.getByRole("button", { name: "Edit source TEST Seller" }).click();
  await panel.getByLabel("Cost price ₹ (optional)").fill("1200");
  await panel.getByRole("button", { name: "Save source" }).click();
  await expect(panel).toContainText("Cost ₹1,200 · margin −₹200 (-17%)");
  expect((await sourceRow())[0].cost_price_paise).toBe(120000);
});

test("never reaches the website or other roles", async ({ page }) => {
  // Public product page: no supplier name, link or cost
  const html = await (await page.request.get(`/p/${slug}`)).text();
  expect(html).toContain("TEST Sourcing Product");
  for (const secret of ["TEST Seller", "amazon.in/dp/TEST123", "9812345678", "minimum 10 pieces"]) expect(html).not.toContain(secret);

  // Public API: table blocked
  expect((await publicClient().from("product_sourcing").select("*").limit(1)).error).not.toBeNull();

  // Signed-in viewer: the database returns nothing
  const { data } = await publicClient().auth.signInWithPassword({ email: "test-viewer@example.com", password: state().password });
  const viewer = publicClient(data.session!.access_token);
  expect((await viewer.from("product_sourcing").select("*").eq("product_id", productId)).data ?? []).toHaveLength(0);
});

test("source price + margin work out our price; a typed price keeps the real margin; empty = typed by hand", async ({ page }) => {
  const pricing = async () => (await admin().from("product_pricing").select("source_price_paise, margin_percent").eq("product_id", pricingId).maybeSingle()).data;
  const ourPrice = async () => (await admin().from("products").select("price_paise").eq("id", pricingId).single()).data!.price_paise;
  const open = async () => { await page.goto(`/admin/products/${pricingId}`); await page.waitForLoadState("networkidle"); };
  const save = async () => { await page.getByRole("button", { name: "Save product" }).click(); };
  const price = page.getByLabel("Price (₹)", { exact: true });

  // ₹1,234 + 20 % = ₹1,480.80 → ₹1,480 (nearest ₹10)
  await open();
  await page.getByLabel("Source price (₹, optional)").fill("1234");
  await page.getByLabel("Margin (%, optional)").fill("20");
  await expect(price).toHaveValue("1480");
  await save();
  await expect(page.getByTestId("toast")).toContainText("Saved");
  expect(await pricing()).toEqual({ source_price_paise: 123400, margin_percent: 20 });
  expect(await ourPrice()).toBe(148000);

  // Price changed by hand → the stored margin becomes the real one
  await open();
  await price.fill("1500");
  await expect(page.getByText("21.56% on the source price")).toBeVisible();
  await save();
  await expect(page.getByTestId("toast")).toContainText("Saved");
  expect(await pricing()).toEqual({ source_price_paise: 123400, margin_percent: 21.56 });

  // A margin needs a source price
  await open();
  await page.getByLabel("Source price (₹, optional)").fill("");
  await save();
  await expect(page.getByText("Add the source price too, or clear the margin")).toBeVisible();

  // Both empty → a price typed by hand: no pricing row, our price kept
  await page.getByLabel("Margin (%, optional)").fill("");
  await save();
  await expect(page.getByTestId("toast")).toContainText("Saved");
  expect(await pricing()).toBeNull();
  expect(await ourPrice()).toBe(150000);

  // Never public, never for a viewer
  expect((await publicClient().from("product_pricing").select("*").limit(1)).error).not.toBeNull();
  const { data } = await publicClient().auth.signInWithPassword({ email: "test-viewer@example.com", password: state().password });
  expect((await publicClient(data.session!.access_token).from("product_pricing").select("*")).data ?? []).toHaveLength(0);
});

test("deletes a source", async ({ page }) => {
  await page.goto(`/admin/products/${productId}`);
  const panel = page.locator("section", { hasText: "Sourcing · private" });
  page.once("dialog", (d) => d.accept());
  await panel.getByRole("button", { name: "Delete source TEST Seller" }).click();
  await expect(panel).toContainText("No source yet");
  expect(await sourceRow()).toHaveLength(0);
});
