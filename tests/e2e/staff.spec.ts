import { expect, test, type Browser, type Page } from "@playwright/test";
import { admin } from "./support/db";
import { asAdmin, asViewer } from "./support/fixtures";
import { ownerSession } from "./support/owner";

/** Admin → Staff (owner only): add, first sign-in, change role, reset password, turn access off/on. */
test.describe.configure({ mode: "serial" });

const EMAIL = "test-staff-1@example.com";
const staffRow = async () => (await admin().from("staff").select("*").eq("email", EMAIL).maybeSingle()).data;

let owner: Page;
let end: () => Promise<unknown>;
let tempPassword = "";
let ownPassword = "";

test.beforeAll(async ({ browser, baseURL }) => {
  const ctx = await browser.newContext();
  ({ end } = await ownerSession(ctx, baseURL!));
  owner = await ctx.newPage();
});

test.afterAll(async () => {
  await end?.();
  await owner?.context().close();
  const row = await staffRow();
  if (row) await admin().auth.admin.deleteUser(row.auth_user_id);
});

async function signIn(browser: Browser, password: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/admin/login");
  await page.fill("#f-email", EMAIL);
  await page.fill("#f-password", password);
  await page.click("main button[type=submit]");
  return page;
}

test("only the owner can open Staff", async ({ browser }) => {
  for (const storageState of [asAdmin, asViewer]) {
    const page = await (await browser.newContext({ storageState })).newPage();
    await page.goto("/admin/staff");
    await page.waitForURL(/no-access/);
    await page.context().close();
  }
});

test("owner adds a sales agent and gets a one-time temporary password", async () => {
  await owner.goto("/admin/staff");
  await expect(owner.locator("main")).toContainText("What each role can do");
  await owner.getByRole("link", { name: "Add staff" }).click();
  const main = owner.locator("main");

  await main.getByRole("button", { name: "Add staff member" }).click();
  await expect(main).toContainText("Enter their name");

  await owner.getByLabel("Full name").fill("TEST Sales Agent");
  await owner.getByLabel("Email (used to sign in)").fill(EMAIL.toUpperCase());
  await owner.getByLabel("Mobile (optional)").fill("90000 00050");
  await owner.getByRole("radio", { name: /Sales agent/ }).check();
  await main.getByRole("button", { name: "Add staff member" }).click();
  await expect(main).toContainText("TEST Sales Agent can now sign in.", { timeout: 30_000 });
  tempPassword = (await owner.getByTestId("temp-password").innerText()).trim();
  expect(tempPassword).toMatch(/^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/);
  expect(await staffRow()).toMatchObject({ email: EMAIL, role: "sales_agent", is_active: true, must_change_password: true, phone_e164: "+919000000050" });

  // Same email again is refused.
  await owner.goto("/admin/staff/new");
  await owner.getByLabel("Full name").fill("TEST Duplicate");
  await owner.getByLabel("Email (used to sign in)").fill(EMAIL);
  await main.getByRole("button", { name: "Add staff member" }).click();
  await expect(main).toContainText("Someone on your team already uses this email");
});

test("the new person signs in, must choose their own password, and sees only their areas", async ({ browser }) => {
  const page = await signIn(browser, tempPassword);
  await page.waitForURL(/\/admin\/account\/password/, { timeout: 60_000 });
  ownPassword = `Own-${Math.random().toString(36).slice(2)}-7`;
  await page.getByLabel("New password", { exact: true }).fill(ownPassword);
  await page.getByLabel("Confirm new password").fill(ownPassword);
  await page.locator("main button[type=submit]").click();
  await page.waitForURL(/\/admin(\?|$)/, { timeout: 60_000 });
  const nav = page.getByRole("navigation", { name: "Admin" }).first();
  await expect(nav.getByRole("link", { name: "Inquiries" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Products" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Staff" })).toHaveCount(0);
  expect((await staffRow())?.must_change_password).toBe(false);
  await page.context().close();
});

test("owner changes the role and resets the password", async () => {
  await owner.goto("/admin/staff");
  await owner.locator("main").getByRole("link", { name: /TEST Sales Agent/ }).click();
  const main = owner.locator("main");
  await owner.getByRole("radio", { name: /Catalog manager/ }).check();
  await main.getByRole("button", { name: "Save changes" }).click();
  await expect(main).toContainText("Saved.", { timeout: 30_000 });
  expect((await staffRow())?.role).toBe("catalog_manager");

  await main.getByRole("button", { name: "Reset password" }).click();
  await expect(owner.getByTestId("temp-password")).toBeVisible({ timeout: 30_000 });
  expect((await staffRow())?.must_change_password).toBe(true);
});

test("turning access off blocks sign-in; turning it on lets them back in", async ({ browser }) => {
  const resetPassword = (await owner.getByTestId("temp-password").innerText()).trim();
  const main = owner.locator("main");
  await main.getByRole("button", { name: "Turn off access" }).click();
  await expect(owner.getByTestId("toast")).toContainText("Access turned off", { timeout: 30_000 });
  expect((await staffRow())?.is_active).toBe(false);

  let page = await signIn(browser, resetPassword);
  await expect(page.locator("main")).toContainText("Email or password is incorrect.", { timeout: 30_000 });
  await page.context().close();

  await main.getByRole("button", { name: "Turn access back on" }).click();
  await expect(owner.getByTestId("toast")).toContainText("Access turned back on", { timeout: 30_000 });
  page = await signIn(browser, resetPassword);
  await page.waitForURL(/\/admin\/account\/password/, { timeout: 60_000 });
  await page.context().close();
});

test("the owner's own row can't be opened for editing", async () => {
  const { data } = await admin().from("staff").select("id").eq("role", "owner").single();
  const res = await owner.goto(`/admin/staff/${data!.id}`);
  expect(res?.status()).toBe(404);
});
