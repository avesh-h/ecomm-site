import { expect, test } from "@playwright/test";
import { admin, state, testPhone } from "./support/db";
import { asAdmin, asViewer } from "./support/fixtures";

/** Phase 3 · Part C — Admin → Inquiries: list, filters, detail, statuses with history, notes. */
test.describe.configure({ mode: "serial" });

let inquiryId = "";
let ref = "";

test.beforeAll(async () => {
  const p = state().storefrontProduct;
  const { data, error } = await admin().from("inquiries").insert({
    product_id: p.id, product_name: p.name, variant_label: "Colour: Ivory", channel: "callback",
    phone_e164: testPhone(30), name: "TEST Riya Sharma", message: "TEST do you deliver to Pune?", source_path: `/p/${p.slug}`,
  }).select("id, ref_code").single();
  if (error) throw error;
  inquiryId = data.id;
  ref = data.ref_code;
});

test.afterAll(async () => {
  await admin().from("inquiries").delete().eq("id", inquiryId);
});

test.describe("admin", () => {
  test.use({ storageState: asAdmin });

  test("list shows the inquiry; search and status filters work", async ({ page }) => {
    await page.goto("/admin");
    await page.getByRole("link", { name: "Inquiries" }).first().click();
    await page.waitForURL(/\/admin\/inquiries$/);
    const main = page.locator("main");
    await expect(main.getByRole("link", { name: /TEST Riya Sharma/ })).toContainText(state().storefrontProduct.name);

    await page.getByLabel("Search inquiries").fill(ref);
    await main.getByRole("button", { name: "Filter" }).click();
    await expect(main.getByRole("link", { name: /TEST Riya Sharma/ })).toBeVisible();
    await expect(main).toContainText("1 inquiry found");

    await page.goto(`/admin/inquiries?status=lost&q=${ref}`);
    await expect(main).toContainText("No inquiries match.");

    await page.goto(`/admin/inquiries?q=${encodeURIComponent("90000 00030")}&channel=callback`);
    await expect(main.getByRole("link", { name: /TEST Riya Sharma/ })).toBeVisible();
  });

  test("detail: call/WhatsApp links, status change is recorded with who did it, notes timeline", async ({ page }) => {
    await page.goto(`/admin/inquiries/${inquiryId}`);
    const main = page.locator("main");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText("TEST Riya Sharma");
    await expect(main.getByRole("link", { name: "Call" })).toHaveAttribute("href", `tel:${testPhone(30)}`);
    const wa = new URL((await main.getByRole("link", { name: "WhatsApp", exact: true }).getAttribute("href"))!);
    expect(wa.pathname).toBe(`/${testPhone(30).slice(1)}`);
    expect(wa.searchParams.get("text")).toContain(`Ref: ${ref}`);
    await expect(main).toContainText("TEST do you deliver to Pune?");
    await expect(main).toContainText("Inquiry received");

    // Status
    await main.getByRole("button", { name: /^Contacted/ }).click();
    await expect(main.getByRole("button", { name: /^Contacted/ })).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
    await expect(main).toContainText("Status: New → Contacted");
    await expect(main).toContainText("TEST admin");
    const { data } = await admin().from("inquiries").select("status").eq("id", inquiryId).single();
    expect(data?.status).toBe("contacted");

    // Notes
    await main.getByRole("button", { name: "Add note" }).click();
    await expect(main).toContainText("Write a note first");
    await page.getByLabel("Add a note").fill("TEST called, wants 3 metres, will confirm Friday");
    await main.getByRole("button", { name: "Add note" }).click();
    await expect(main.locator("ol")).toContainText("TEST called, wants 3 metres, will confirm Friday", { timeout: 30_000 });
    await expect(page.getByLabel("Add a note")).toHaveValue("");
    const { data: notes } = await admin().from("inquiry_notes").select("body, staff_id").eq("inquiry_id", inquiryId);
    expect(notes).toHaveLength(1);
    expect(notes![0].staff_id).toBeTruthy();
  });

  test("dashboard links New inquiries to the filtered list", async ({ page }) => {
    await page.goto("/admin");
    await page.getByRole("link", { name: /Waiting for a reply/ }).click();
    await page.waitForURL(/status=new/);
    await expect(page.locator("main nav[aria-label=Status] a[aria-current=page]")).toContainText("New");
  });
});

test.describe("viewer", () => {
  test.use({ storageState: asViewer });

  test("cannot open inquiries", async ({ page }) => {
    await page.goto(`/admin/inquiries/${inquiryId}`);
    await page.waitForURL(/no-access/);
    await page.goto("/admin/inquiries");
    await page.waitForURL(/no-access/);
  });
});
