import { expect, test } from "@playwright/test";
import { state } from "./support/db";
import { asAdmin } from "./support/fixtures";

/** Messages, kept form values and failure handling (validation & error-handling checkpoint). */

test.describe("admin", () => {
  test.use({ storageState: asAdmin });

  test("a ?toast= code shows its fixed message once, then leaves the address bar", async ({ page }) => {
    await page.goto("/admin/categories?toast=saved");
    await expect(page.getByTestId("toast")).toHaveText(/Saved\./);
    await expect(page).not.toHaveURL(/toast=/, { timeout: 5_000 });
    await expect(page.getByTestId("toast")).toBeHidden({ timeout: 10_000 }); // success fades away

    await page.goto("/admin/categories?toast=%3Cb%3Ehacked%3C%2Fb%3E"); // unknown codes show nothing
    await page.waitForTimeout(500);
    await expect(page.getByTestId("toast")).toHaveCount(0);
  });

  test("a form keeps what you typed when the server says it's wrong", async ({ page }) => {
    await page.goto("/admin/settings");
    const field = page.getByLabel("Default WhatsApp number");
    const original = await field.inputValue();
    await field.fill("12345");
    await page.locator("main button[type=submit]").click();
    await expect(page.locator("main")).toContainText("Enter a WhatsApp number like");
    await expect(field).toHaveValue("12345"); // not wiped, not reset to the old number
    expect(original).not.toBe("12345");
  });
});

test.describe("website", () => {
  test("impossible product / category addresses are a quick 404", async ({ page }) => {
    for (const url of ["/p/NOT_A_SLUG!", `/p/${"a".repeat(200)}`, "/c/a/b/c/d/e/f/g/h/i/j"]) {
      const res = await page.goto(url);
      expect(res?.status(), url).toBe(404);
    }
  });

  test("offline while sending an inquiry: a clear message, and the text is kept", async ({ page, context }) => {
    await page.goto(`/p/${state().storefrontProduct.slug}`);
    await page.locator("main").getByRole("button", { name: "Inquire on WhatsApp" }).click();
    const sheet = page.getByRole("dialog", { name: state().storefrontProduct.name });
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(1_700);
    await sheet.getByLabel("Message (optional)").fill("TEST offline message");
    await context.setOffline(true);
    await sheet.getByRole("button", { name: "Continue on WhatsApp" }).click();
    await expect(sheet).toContainText(/offline|couldn’t reach our server/, { timeout: 15_000 });
    await expect(sheet.getByLabel("Message (optional)")).toHaveValue("TEST offline message");
    await context.setOffline(false);
  });
});
