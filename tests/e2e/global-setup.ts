import { chromium, type FullConfig } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { AUTH_DIR, FIXTURES, admin, cleanupWithRetry, saveState, state, type TestState } from "./support/db";

/*
 * Runs once before all tests:
 *   1. removes leftovers from an earlier interrupted run,
 *   2. creates test staff (admin + viewer) and TEST categories,
 *   3. creates one live TEST product with 6 photos for the storefront tests,
 *   4. signs in once per role and saves the session (avoids Supabase's sign-in rate limit).
 */
export default async function globalSetup(config: FullConfig) {
  const startedAt = new Date().toISOString();
  // Leftovers from an interrupted earlier run (incl. its history rows), then note when this run began.
  let previous: string | undefined;
  try { previous = state().startedAt; } catch { /* first run */ }
  await cleanupWithRetry(previous);
  saveState({ startedAt } as TestState);
  const sb = admin();
  const password = `Test-${Math.random().toString(36).slice(2)}-9`;

  const users = {} as { admin: string; viewer: string };
  for (const role of ["admin", "viewer"] as const) {
    const email = `test-${role}@example.com`;
    const { data, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    const r = await sb.from("staff").insert({ auth_user_id: data.user.id, full_name: `TEST ${role}`, email, role, must_change_password: false });
    if (r.error) throw r.error;
    users[role] = data.user.id;
  }

  const parent = await sb.from("categories").insert({ name: "TEST Fabrics", slug: "test-fabrics" }).select("id").single();
  if (parent.error) throw parent.error;
  const child = await sb.from("categories").insert({ name: "TEST Lace", slug: "test-lace", parent_id: parent.data.id }).select("id").single();
  if (child.error) throw child.error;

  // Storefront fixture: a live product with 6 photos (one uploaded pair, reused).
  const base = `products/test-e2e-${crypto.randomUUID()}`;
  for (const w of [600, 900, 1200]) {
    const up = await sb.storage.from("product-images").upload(`${base}-${w}.webp`, fs.readFileSync(path.join(FIXTURES, `plate-${w}.webp`)), { contentType: "image/webp" });
    if (up.error) throw up.error;
  }
  const product = { name: "TEST Storefront Linen", slug: "test-storefront-linen" };
  const p = await sb.from("products").insert({
    ...product, primary_category_id: child.data.id, price_mode: "show", price_paise: 129900,
    short_description: "TEST product for the storefront tests.", status: "active",
  }).select("id").single();
  if (p.error) throw p.error;
  const imgs = await sb.from("product_images").insert(Array.from({ length: 6 }, (_, i) => ({
    product_id: p.data.id, storage_path: base, widths: [600, 900, 1200], width: 1200, height: 1500,
    alt: `TEST linen photo ${i + 1}`, sort_order: i, tone: "#cdb79a",
  })));
  if (imgs.error) throw imgs.error;

  saveState({ startedAt, password, users, categories: { parent: parent.data.id, child: child.data.id }, storefrontProduct: { id: p.data.id, ...product } });

  // Sign in once per role and keep the session cookies for the tests.
  const baseURL = config.projects[0].use.baseURL!;
  const browser = await chromium.launch({ channel: process.env.CI ? undefined : "chrome" });
  for (const role of ["admin", "viewer"] as const) {
    const page = await browser.newPage();
    await page.goto(`${baseURL}/admin/login`);
    await page.fill("#f-email", `test-${role}@example.com`);
    await page.fill("#f-password", password);
    await page.click("main button[type=submit]");
    await page.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 60_000 });
    await page.context().storageState({ path: path.join(AUTH_DIR, `${role}.json`) });
    await page.close();
  }
  await browser.close();
}
