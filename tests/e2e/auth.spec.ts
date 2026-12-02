import { expect, test } from "@playwright/test";
import { asAdmin, asViewer } from "./support/fixtures";

/** Who can open what in the admin. */

test("signed-out visitors are sent to the login page", async ({ page }) => {
  await page.goto("/admin/products");
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("a wrong password shows one generic message", async ({ page }) => {
  await page.goto("/admin/login");
  await page.fill("#f-email", "test-viewer@example.com");
  await page.fill("#f-password", "definitely-wrong-password");
  await page.click("main button[type=submit]");
  await expect(page.locator("main [role=alert]")).toHaveText("Email or password is incorrect.");
});

test.describe("viewer role", () => {
  test.use({ storageState: asViewer });
  test("cannot open products or categories", async ({ page }) => {
    for (const path of ["/admin/products", "/admin/categories"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/admin\/no-access/);
    }
  });
});

test.describe("admin role", () => {
  test.use({ storageState: asAdmin });
  test("sees Products and Categories in the menu", async ({ page }) => {
    await page.goto("/admin");
    await expect(page.locator("a[href='/admin/products']").first()).toBeVisible();
    await expect(page.locator("a[href='/admin/categories']").first()).toBeVisible();
  });
});
