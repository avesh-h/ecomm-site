import { expect, test } from "@playwright/test";
import { routeInquiry } from "../../src/lib/inquiry-routing";
import { admin, state } from "./support/db";
import { asAdmin } from "./support/fixtures";

/** Phase 3 · Part A — which WhatsApp number receives a product's inquiry (decision D28). */
test.describe.configure({ mode: "serial" });

const siteDefault = async () =>
  ((await admin().from("site_settings").select("value").eq("key", "inquiry.whatsapp_default").single()).data?.value as string) ?? null;

test("routing rule: product → category → parent categories → site default", () => {
  const cats = [
    { id: "fashion", parentId: null, name: "Fashion", inquiryWhatsapp: "+911111111111" },
    { id: "women", parentId: "fashion", name: "Women", inquiryWhatsapp: null },
    { id: "suits", parentId: "women", name: "Suits", inquiryWhatsapp: null },
    { id: "home", parentId: null, name: "Home", inquiryWhatsapp: null },
  ];
  expect(routeInquiry("+912222222222", "suits", cats, "+919999999999")).toEqual({ number: "+912222222222", source: "product" });
  expect(routeInquiry(null, "suits", cats, "+919999999999")).toEqual({ number: "+911111111111", source: "category", categoryName: "Fashion" });
  expect(routeInquiry(null, "home", cats, "+919999999999")).toEqual({ number: "+919999999999", source: "default" });
  expect(routeInquiry(null, "home", cats, null)).toEqual({ number: null, source: "none" });
});

test.describe("admin", () => {
  test.use({ storageState: asAdmin });

  test("Settings shows the default number and refuses an invalid one (without changing it)", async ({ page }) => {
    const before = await siteDefault();
    await page.goto("/admin/settings");
    const field = page.getByLabel("Default WhatsApp number");
    await expect(field).toHaveValue(/\+91 \d{5} \d{5}/);
    await field.fill("12345");
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.locator("main")).toContainText("Enter a WhatsApp number like");
    expect(await siteDefault()).toBe(before);
  });

  test("a category number is saved and inherited by its sub-categories", async ({ page }) => {
    const { categories } = state();
    await page.goto(`/admin/categories/${categories.parent}`);
    await expect(page.locator("main")).toContainText("(the site default)");
    await page.getByLabel("WhatsApp number").fill("98123 45678");
    await page.locator("main button[type=submit]").filter({ hasText: "Save category" }).click();
    await page.waitForURL(/toast=saved/);
    const { data } = await admin().from("categories").select("inquiry_whatsapp").eq("id", categories.parent).single();
    expect(data?.inquiry_whatsapp).toBe("+919812345678");

    await page.goto(`/admin/categories/${categories.child}`);
    await expect(page.locator("main")).toContainText("Empty: inquiries go to +91 98123 45678 (from category “TEST Fabrics”)");
  });

  test("a product shows the inherited number and can override it", async ({ page }) => {
    const p = state().storefrontProduct;
    await page.goto(`/admin/products/${p.id}`);
    const main = page.locator("main");
    await expect(main).toContainText("Empty: inquiries go to +91 98123 45678 (from category “TEST Fabrics”)");

    const field = page.getByLabel("Own number (optional)");
    await field.fill("12345");
    await main.locator("button[type=submit]").filter({ hasText: "Save product" }).click();
    await expect(main).toContainText("Enter a phone number like");

    await field.fill("+91 70000 11111"); // (the error message stays until the next save, like every form)
    const btn = main.locator("button[type=submit]").filter({ hasText: /Save product|Saving/ });
    await btn.click();
    await expect(btn).toHaveText("Save product", { timeout: 60_000 });
    await expect(page.getByTestId("toast")).toContainText("Saved.");
    const { data } = await admin().from("products").select("inquiry_whatsapp").eq("id", p.id).single();
    expect(data?.inquiry_whatsapp).toBe("+917000011111");
    await expect(main).toContainText("This product’s inquiries go to this number.");
  });
});

test("website header links to the site default WhatsApp number", async ({ page }) => {
  const number = await siteDefault();
  test.skip(!number, "no site default set");
  await page.goto("/");
  await expect(page.locator("header").getByRole("link", { name: "Chat with us on WhatsApp" }))
    .toHaveAttribute("href", `https://wa.me/${number!.replace(/\D/g, "")}`);
});
