import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { FIXTURES, admin, publicClient, state, storageUrl } from "./support/db";
import { asAdmin } from "./support/fixtures";

/** Photo rules (decision D23): 4:5, size budget, no blurry photos, Fill/Whole, colour while loading. */
test.use({ storageState: asAdmin });

const fx = (f: string) => path.join(FIXTURES, f);
const bytes = async (p: string) => (await (await fetch(storageUrl(p))).arrayBuffer()).byteLength;

/** Reads width/height from a WebP file header (VP8 / VP8L / VP8X). */
async function webpSize(p: string) {
  const b = Buffer.from(await (await fetch(storageUrl(p))).arrayBuffer());
  const kind = b.toString("ascii", 12, 16);
  if (kind === "VP8X") return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
  if (kind === "VP8L") { const v = b.readUInt32LE(21); return { w: 1 + (v & 0x3fff), h: 1 + ((v >> 14) & 0x3fff) }; }
  return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
}

test("product photos: too-small refused, wide → Whole, saved light and 4:5 with a colour", async ({ page }) => {
  await page.goto("/admin/products/new");
  const main = page.locator("main");
  await page.fill("#f-name", "TEST Photo Rules");
  await page.selectOption("#f-primaryCategoryId", state().categories.child);
  await page.fill("#f-price", "999");

  await page.setInputFiles("main input[type=file]", fx("small.png"));
  await expect(main).toContainText("too small");
  await expect(main.locator("ol li")).toHaveCount(0);

  await page.setInputFiles("main input[type=file]", fx("wide.jpg"));
  await expect(main.locator("ol li")).toHaveCount(1, { timeout: 30_000 });
  await expect(main.getByRole("radio", { name: "Whole product" })).toHaveAttribute("aria-checked", "true"); // switched automatically
  await main.getByRole("radio", { name: "Fill frame" }).click();
  await expect(main).toContainText("too small"); // explains why Fill isn't possible
  await expect(main.getByRole("radio", { name: "Whole product" })).toHaveAttribute("aria-checked", "true");

  await page.setInputFiles("main input[type=file]", fx("photo.jpg"));
  await expect(main.locator("ol li")).toHaveCount(2, { timeout: 30_000 });
  await expect(main.locator("ol li").nth(1).getByRole("radio", { name: "Fill frame" })).toHaveAttribute("aria-checked", "true");
  await main.locator("ol li input").nth(0).fill("TEST wide photo");
  await main.locator("ol li input").nth(1).fill("TEST portrait photo");
  await page.click("main button[type=submit]");
  await page.waitForURL(/\/admin\/products\/[0-9a-f-]{36}\?toast=saved/, { timeout: 60_000 });

  const id = page.url().match(/products\/([0-9a-f-]{36})/)![1];
  const { data: imgs } = await admin().from("product_images").select("storage_path, tone").eq("product_id", id);
  expect(imgs).toHaveLength(2);
  for (const i of imgs!) {
    expect(i.tone).toMatch(/^#[0-9a-f]{6}$/);
    expect(await bytes(`${i.storage_path}-600.webp`)).toBeLessThanOrEqual(120 * 1024);
    expect(await bytes(`${i.storage_path}-900.webp`)).toBeLessThanOrEqual(200 * 1024);
    expect(await bytes(`${i.storage_path}-1200.webp`)).toBeLessThanOrEqual(300 * 1024);
    expect(await webpSize(`${i.storage_path}-1200.webp`)).toEqual({ w: 1200, h: 1500 });
    expect(await webpSize(`${i.storage_path}-900.webp`)).toEqual({ w: 900, h: 1125 });
    expect(await webpSize(`${i.storage_path}-600.webp`)).toEqual({ w: 600, h: 750 });
  }
});

test("photo storage refuses heavy or non-WebP files, even for signed-in staff", async () => {
  const { data } = await publicClient().auth.signInWithPassword({ email: "test-admin@example.com", password: state().password });
  const staff = publicClient(data.session!.access_token).storage.from("product-images");
  const big = await staff.upload("products/test-e2e-big.webp", Buffer.alloc(400 * 1024, 1), { contentType: "image/webp" });
  const jpg = await staff.upload("products/test-e2e-x.jpg", fs.readFileSync(fx("wide.jpg")), { contentType: "image/jpeg" });
  await admin().storage.from("product-images").remove(["products/test-e2e-big.webp", "products/test-e2e-x.jpg"]);
  expect(big.error?.message).toMatch(/maximum allowed size/i);
  expect(jpg.error?.message).toMatch(/not supported/i);
});

test("category photo gets the same rules and saves its colour", async ({ page }) => {
  const { categories } = state();
  await page.goto(`/admin/categories/${categories.parent}`);
  const main = page.locator("main");
  await page.setInputFiles("main input[type=file]", fx("wide.jpg"));
  await expect(main.getByRole("radio", { name: "Whole product" })).toHaveAttribute("aria-checked", "true", { timeout: 30_000 });
  await main.locator("button[type=submit]").filter({ hasText: "Save category" }).click();
  await page.waitForURL(/toast=saved/);
  const { data } = await admin().from("categories").select("image_path, image_tone").eq("id", categories.parent).single();
  expect(data?.image_path).toBeTruthy();
  expect(data?.image_tone).toMatch(/^#[0-9a-f]{6}$/);
});
