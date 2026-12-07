import { expect, test, type Page } from "@playwright/test";
import { admin, state, testPhone } from "./support/db";

/**
 * Phase 3 · Part B — the inquiry sheet: every inquiry saved; WhatsApp or call back; spam checks.
 * D34 — two buttons: "Place order" (quantity, intent=order) and "Ask a question" (intent=inquiry).
 */
test.describe.configure({ mode: "serial" });

const PRODUCT_NUMBER = "+917000022222";
let variantIds: string[] = [];

test.beforeAll(async () => {
  const p = state().storefrontProduct;
  await admin().from("products").update({ inquiry_whatsapp: PRODUCT_NUMBER }).eq("id", p.id);
  const { data } = await admin().from("product_variants").insert([
    { product_id: p.id, options: { Colour: "Ivory" }, sort_order: 0 },
    { product_id: p.id, options: { Colour: "Sage" }, sort_order: 1 },
  ]).select("id");
  variantIds = (data ?? []).map((v) => v.id);
});

test.afterAll(async () => {
  await admin().from("product_variants").delete().in("id", variantIds);
  await admin().from("products").update({ inquiry_whatsapp: null }).eq("id", state().storefrontProduct.id);
});

const inquiries = async () =>
  (await admin().from("inquiries").select("*").eq("product_id", state().storefrontProduct.id).order("created_at")).data ?? [];

async function openSheet(page: Page, button: "Ask a question" | "Place order" = "Ask a question") {
  await page.goto(`/p/${state().storefrontProduct.slug}`);
  await page.locator("main").getByRole("button", { name: button }).click();
  const sheet = page.getByRole("dialog", { name: state().storefrontProduct.name });
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(1_700); // people take longer than the 1.5 s "too fast" check
  return sheet;
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

  test("call back needs a mobile number, then is saved with the chosen colour", async ({ page }) => {
    const sheet = await openSheet(page);
    await expect(sheet).toContainText("Colour: Ivory".replace("Colour: ", "")); // chosen variant shown
    await expect(sheet.getByLabel("Quantity")).toHaveCount(0); // questions don't ask for a quantity
    await sheet.getByRole("button", { name: "Request a call back" }).click();
    await expect(sheet).toContainText("Add your mobile number so we can call you back");

    await sheet.getByLabel("Your mobile number").fill("90000 00001");
    await sheet.getByLabel("Message (optional)").fill("TEST please call after 6pm");
    await sheet.getByRole("button", { name: "Request a call back" }).click();
    await expect(sheet).toContainText("Thank you — we’ll call you soon.", { timeout: 45_000 });
    const ref = (await sheet.innerText()).match(/INQ-[2-9A-HJ-NP-Z]{5}/)?.[0];
    expect(ref).toBeTruthy();

    const row = (await inquiries()).find((i) => i.ref_code === ref)!;
    expect(row).toMatchObject({
      channel: "callback", phone_e164: testPhone(1), message: "TEST please call after 6pm",
      product_name: state().storefrontProduct.name, variant_label: "Colour: Ivory", status: "new", whatsapp_to: null,
      intent: "inquiry", quantity: null,
    });
    expect(row.contact_id).toBeTruthy();
    expect(row.client_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  test("Continue on WhatsApp saves the inquiry and jumps straight into WhatsApp", async ({ page }) => {
    await page.route("https://wa.me/**", (r) => r.fulfill({ body: "WhatsApp" }));
    const sheet = await openSheet(page);
    await page.locator("main").getByRole("button", { name: "Sage", exact: true }).count(); // (sheet is modal; colour stays Ivory)
    await sheet.getByRole("button", { name: "Continue on WhatsApp" }).click();
    await page.waitForURL(/^https:\/\/wa\.me\//, { timeout: 45_000 });
    const url = new URL(page.url());
    expect(url.pathname).toBe(`/${PRODUCT_NUMBER.replace("+", "")}`);
    const text = url.searchParams.get("text")!;
    expect(text).toContain(`I have a question about *${state().storefrontProduct.name}* (Colour: Ivory)`);
    expect(text).toMatch(/Ref: INQ-[2-9A-HJ-NP-Z]{5}/);
    expect(text).toContain(`/p/${state().storefrontProduct.slug}`);
    const last = (await inquiries()).at(-1)!;
    expect(last).toMatchObject({ channel: "whatsapp", whatsapp_to: PRODUCT_NUMBER, phone_e164: null });
  });
});

test.describe("on desktop", () => {
  test("WhatsApp shows an Open WhatsApp button with the ready message", async ({ page }) => {
    const sheet = await openSheet(page);
    await sheet.getByLabel("Your mobile number").fill("+91 90000 00002");
    await sheet.getByLabel("Message (optional)").fill("TEST is the Sage one in stock?");
    await sheet.getByRole("button", { name: "Continue on WhatsApp" }).click();
    const link = sheet.getByRole("link", { name: "Open WhatsApp" });
    await expect(link).toBeVisible({ timeout: 45_000 }); // saving talks to the database a few times
    const href = new URL((await link.getAttribute("href"))!);
    expect(href.pathname).toBe(`/${PRODUCT_NUMBER.replace("+", "")}`);
    expect(href.searchParams.get("text")).toContain("TEST is the Sage one in stock?");
    const last = (await inquiries()).at(-1)!;
    expect(last).toMatchObject({ channel: "whatsapp", phone_e164: testPhone(2), message: "TEST is the Sage one in stock?" });
  });

  test("Place order: quantity picker, saved as an order, WhatsApp message says order × qty", async ({ page }) => {
    const sheet = await openSheet(page, "Place order");
    await expect(sheet).toContainText("Place your order");
    await expect(sheet).toContainText("No payment now");
    const qty = sheet.getByLabel("Quantity");
    await expect(qty).toHaveValue("1");
    await expect(sheet.getByRole("button", { name: "One less" })).toBeDisabled();
    await sheet.getByRole("button", { name: "One more" }).click();
    await sheet.getByRole("button", { name: "One more" }).click();
    await expect(qty).toHaveValue("3");
    await sheet.getByRole("button", { name: "Continue on WhatsApp" }).click();
    const link = sheet.getByRole("link", { name: "Open WhatsApp" });
    await expect(link).toBeVisible({ timeout: 45_000 });
    await expect(sheet).toContainText("saved your order");
    const text = new URL((await link.getAttribute("href"))!).searchParams.get("text")!;
    expect(text).toContain(`I'd like to order *${state().storefrontProduct.name}* (Colour: Ivory) × 3.`);
    const last = (await inquiries()).at(-1)!;
    expect(last).toMatchObject({ intent: "order", quantity: 3, status: "new", channel: "whatsapp" });
  });

  test("spam checks: too fast, hidden trap field, and the rate limit", async ({ page }) => {
    // Too fast
    await page.goto(`/p/${state().storefrontProduct.slug}`);
    await page.locator("main").getByRole("button", { name: "Ask a question" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("button", { name: "Continue on WhatsApp" }).click();
    await expect(sheet).toContainText("That was quick!");

    // Hidden trap field filled in (what a bot does)
    await page.waitForTimeout(1_700);
    await sheet.locator('input[name="company"]').evaluate((el: HTMLInputElement) => { el.value = "Spam Inc"; });
    await sheet.getByRole("button", { name: "Continue on WhatsApp" }).click();
    await expect(sheet).toContainText("Something went wrong");
    await sheet.locator('input[name="company"]').evaluate((el: HTMLInputElement) => { el.value = ""; });

    // Rate limit: 5 inquiries per visitor per 10 minutes (3 were sent above).
    const before = (await inquiries()).length;
    for (let i = 0; i < 4; i++) {
      await sheet.getByLabel("Your mobile number").fill(`90000 000${10 + i}`);
      await sheet.getByRole("button", { name: "Request a call back" }).click();
      if (i < 5 - before) {
        await expect(sheet).toContainText("Thank you", { timeout: 45_000 });
        await page.goto(`/p/${state().storefrontProduct.slug}`);
        await page.locator("main").getByRole("button", { name: "Ask a question" }).click();
        await page.waitForTimeout(1_700);
      } else {
        await expect(sheet).toContainText("You’ve sent several inquiries just now", { timeout: 45_000 });
        break;
      }
    }
    expect((await inquiries()).length).toBe(5);
  });
});
