import { expect, test } from "@playwright/test";
import { admin, state, testPhone } from "./support/db";
import { asAdmin, asViewer } from "./support/fixtures";

/** Phase 3 · Part C — Admin → Inquiries: list, filters, detail, statuses with history, notes. */
test.describe.configure({ mode: "serial" });

let inquiryId = "";
let ref = "";
let orderId = "";

test.beforeAll(async () => {
  const p = state().storefrontProduct;
  const { data, error } = await admin().from("inquiries").insert({
    product_id: p.id, product_name: p.name, variant_label: "Colour: Ivory", channel: "callback",
    phone_e164: testPhone(30), name: "TEST Riya Sharma", message: "TEST do you deliver to Pune?", source_path: `/p/${p.slug}`,
  }).select("id, ref_code").single();
  if (error) throw error;
  inquiryId = data.id;
  ref = data.ref_code;
  const { data: o, error: e2 } = await admin().from("inquiries").insert({
    product_id: p.id, product_name: p.name, intent: "order", quantity: 2, channel: "callback",
    phone_e164: testPhone(31), name: "TEST Arjun Mehta", source_path: `/p/${p.slug}`,
  }).select("id").single();
  if (e2) throw e2;
  orderId = o.id;
});

test.afterAll(async () => {
  await admin().from("inquiries").delete().in("id", [inquiryId, orderId]);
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
    await expect(main).toContainText("1 item found");

    await page.goto(`/admin/inquiries?status=lost&q=${ref}`);
    await expect(main).toContainText("Nothing matches.");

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
    await page.goto("/admin");
    await page.getByRole("link", { name: /Waiting to be confirmed/ }).click();
    await page.waitForURL(/type=order&status=new/);
    await expect(page.locator("main").getByRole("link", { name: /TEST Arjun Mehta/ })).toBeVisible();
  });

  test("orders: type tabs, order-only status steps, and switching an inquiry to an order", async ({ page }) => {
    const main = page.locator("main");
    await page.goto("/admin/inquiries?type=order&q=TEST");
    await expect(main.getByRole("link", { name: /TEST Arjun Mehta/ })).toContainText("Qty 2");
    await expect(main.getByRole("link", { name: /TEST Riya Sharma/ })).toHaveCount(0);
    await expect(main.locator("nav[aria-label=Status]")).toContainText("Shipped");
    await expect(main.locator("nav[aria-label=Status]")).not.toContainText("Negotiating");
    await page.goto("/admin/inquiries?type=inquiry&q=TEST");
    await expect(main.getByRole("link", { name: /TEST Riya Sharma/ })).toBeVisible();
    await expect(main.getByRole("link", { name: /TEST Arjun Mehta/ })).toHaveCount(0);

    // An order shows order steps only
    await page.goto(`/admin/inquiries/${orderId}`);
    await expect(main).toContainText("Order received");
    await expect(main.getByRole("button", { name: /^Contacted/ })).toHaveCount(0);
    await main.getByRole("button", { name: /^Shipped/ }).click();
    await expect(main.getByRole("button", { name: /^Shipped/ })).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
    await expect(main.getByRole("button", { name: "Switch to order" })).toHaveCount(0);

    // Switch the inquiry (currently "Contacted") to an order
    await page.goto(`/admin/inquiries/${inquiryId}`);
    await main.getByRole("button", { name: "Switch to order" }).click();
    await expect(page.getByTestId("toast")).toContainText("Switched to an order", { timeout: 30_000 });
    await expect(main.getByRole("button", { name: /^Confirmed/ })).toHaveAttribute("aria-pressed", "true");
    await expect(main.locator("ol")).toContainText("Switched to order");
    await expect(main).toContainText("Started as a question");
    await expect(main.getByRole("button", { name: "Switch to order" })).toHaveCount(0);
    const { data } = await admin().from("inquiries").select("intent, status, switched_to_order_at").eq("id", inquiryId).single();
    expect(data).toMatchObject({ intent: "order", status: "confirmed" });
    expect(data?.switched_to_order_at).toBeTruthy();
  });
});

test.describe("deleting (D40)", () => {
  test.use({ storageState: asAdmin });

  test("admin deletes one from its page, and several at once from the list; the contact goes too", async ({ page }) => {
    const p = state().storefrontProduct;
    const { data: contact, error: ce } = await admin().from("contacts")
      .insert({ phone_e164: testPhone(40), name: "TEST Delete Me" }).select("id").single();
    if (ce) throw ce;
    const rows = ["TEST Del One", "TEST Del Two", "TEST Del Three"].map((name) => ({
      product_id: p.id, product_name: p.name, channel: "callback", phone_e164: testPhone(40), name, contact_id: contact.id,
    }));
    const { data: made, error } = await admin().from("inquiries").insert(rows).select("id, name");
    if (error) throw error;
    const idOf = (n: string) => made.find((m) => m.name === n)!.id;
    await admin().from("inquiry_notes").insert({ inquiry_id: idOf("TEST Del One"), body: "TEST note" });
    const main = page.locator("main");

    // One, from its own page
    await page.goto(`/admin/inquiries/${idOf("TEST Del One")}`);
    page.once("dialog", (d) => d.accept());
    await main.getByRole("button", { name: "Delete inquiry" }).click();
    await expect(page.getByTestId("toast")).toContainText("Deleted, with its notes", { timeout: 30_000 });
    expect(new URL(page.url()).pathname).toBe("/admin/inquiries");
    const { count: notes } = await admin().from("inquiry_notes").select("id", { count: "exact", head: true }).eq("inquiry_id", idOf("TEST Del One"));
    expect(notes).toBe(0);

    // Several, from the (filtered) list. Cancelling the confirm deletes nothing.
    await page.goto("/admin/inquiries?q=TEST+Del");
    await expect(main.getByRole("link", { name: /TEST Del/ })).toHaveCount(2);
    await expect(main.getByRole("button", { name: "Delete selected" })).toBeDisabled();
    await main.getByLabel("Select all on this page").check();
    await expect(main).toContainText("2 selected");
    page.once("dialog", (d) => d.dismiss());
    await main.getByRole("button", { name: "Delete 2 selected" }).click();
    await expect(main.getByRole("link", { name: /TEST Del/ })).toHaveCount(2);

    page.once("dialog", (d) => d.accept());
    await main.getByRole("button", { name: "Delete 2 selected" }).click();
    await expect(page.getByTestId("toast")).toContainText("Selected items deleted", { timeout: 30_000 });
    expect(new URL(page.url()).searchParams.get("q")).toBe("TEST Del");
    await expect(main).toContainText("Nothing matches.");

    const { count: left } = await admin().from("inquiries").select("id", { count: "exact", head: true }).in("id", made.map((m) => m.id));
    expect(left).toBe(0);
    const { count: contacts } = await admin().from("contacts").select("id", { count: "exact", head: true }).eq("id", contact.id);
    expect(contacts).toBe(0);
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
