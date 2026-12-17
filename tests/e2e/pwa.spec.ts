import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { state } from "./support/db";

/**
 * D36 — the PWA: installable (manifest + iPhone tags) and the service worker (public/sw.js).
 * The service worker runs only in production builds, so the offline tests run against
 * `npm run preview` (E2E_BASE_URL=http://localhost:8787) and are skipped on `next dev`.
 */

test("installable: manifest, iPhone tags, offline page is never indexed", async ({ page, request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ id: "/", start_url: "/", scope: "/", display: "standalone", name: "Saar" });
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);

  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", "Saar");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);

  await page.goto("/offline");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You’re offline.");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).not.toContain("/offline");
});

test("the admin is its own app (D41): own manifest, name and icon on admin pages only", async ({ page, request }) => {
  const res = await request.get("/admin.webmanifest");
  expect(res.headers()["content-type"]).toContain("application/manifest+json");
  const manifest = await res.json();
  expect(manifest).toMatchObject({ id: "/admin", start_url: "/admin", scope: "/admin", display: "standalone", name: "Saar Admin" });
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);

  await page.goto("/admin/login");
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/admin.webmanifest");
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", "Saar Admin");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", "/icons/admin-apple-180.png");
});

/** Waits for the service worker to take control; false on `next dev` (no service worker there). */
async function swReady(page: Page) {
  return page.evaluate(() =>
    Promise.race([
      navigator.serviceWorker.ready.then(async () => {
        if (!navigator.serviceWorker.controller) {
          await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
        }
        return true;
      }),
      new Promise<boolean>((r) => setTimeout(() => r(false), 10_000)),
    ]),
  );
}

/**
 * "No internet". setOffline alone doesn't reach the service worker's own requests in Chrome,
 * so every request (page + service worker) is also failed the way a dead connection fails.
 */
async function goOffline(context: BrowserContext) {
  await context.setOffline(true);
  await context.route("**/*", (route) => route.abort("internetdisconnected"));
}
async function goOnline(context: BrowserContext) {
  await context.unrouteAll();
  await context.setOffline(false);
}

test.describe("service worker (production build only)", () => {
  test.describe.configure({ mode: "serial" });

  test("online: pages come from the internet; offline: saved pages + a notice, else the offline page", async ({ page, context }) => {
    const p = state().storefrontProduct;
    await page.goto("/");
    test.skip(!(await swReady(page)), "no service worker on next dev — run against npm run preview");

    // Online visit → saved for later (network first, so this IS the live page).
    await page.goto(`/p/${p.slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(p.name);
    await expect(page.getByTestId("offline-notice")).toHaveCount(0);
    await expect.poll(() => page.evaluate(async () => {
      const name = (await caches.keys()).find((k) => k.startsWith("saar-pages-"));
      return name ? (await (await caches.open(name)).keys()).map((r) => new URL(r.url).pathname) : [];
    })).toContain(`/p/${p.slug}`);

    await goOffline(context);
    try {
      // A page seen before: the saved copy, with the "prices may have changed" line.
      await page.reload();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(p.name);
      await expect(page.getByTestId("offline-notice")).toContainText("prices and stock may have changed");

      // A page never seen: the offline page, listing what's saved.
      await page.goto("/c/never-visited-test-page");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("You’re offline.");
      const saved = page.getByRole("region", { name: "Saved on this device" });
      await expect(saved.getByRole("link", { name: new RegExp(p.name) })).toBeVisible();
      await saved.getByRole("link", { name: new RegExp(p.name) }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(p.name);

      // The home page (where the installed app opens) is saved when the app is set up.
      await page.goto("/");
      await expect(page.locator("main h1, main h2").first()).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("You’re offline.");
    } finally {
      await goOnline(context);
    }
    await page.reload();
    await expect(page.getByTestId("offline-notice")).toHaveCount(0);
  });

  test("never saves admin pages, searches or anything private", async ({ page }) => {
    await page.goto("/");
    test.skip(!(await swReady(page)), "no service worker on next dev — run against npm run preview");
    await page.goto("/search?q=lace");
    await page.goto("/admin/login");
    const saved = await page.evaluate(async () => {
      const out: string[] = [];
      for (const name of await caches.keys()) {
        for (const r of await (await caches.open(name)).keys()) out.push(new URL(r.url).pathname + new URL(r.url).search);
      }
      return out;
    });
    expect(saved.length).toBeGreaterThan(0);
    expect(saved.filter((u) => u.startsWith("/admin") || u.startsWith("/api") || u.includes("?q="))).toEqual([]);
  });
});
