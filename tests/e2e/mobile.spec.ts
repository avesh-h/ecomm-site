import { expect, test, type Page } from "@playwright/test";
import { state } from "./support/db";

/**
 * Mobile experience (step 2.6): fits every phone width, thumb-sized tap targets, readable text,
 * sticky inquiry bar, gallery dots + full-screen viewer, search, and a light font budget.
 */

const phone = { isMobile: true, hasTouch: true, deviceScaleFactor: 3 };
const pages = () => ["/", "/c/test-fabrics", `/p/${state().storefrontProduct.slug}`, "/search?q=linen"];

/** Visible buttons/links/fields smaller than 44×44 px (inline text links inside paragraphs excluded). */
async function smallTapTargets(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("header a, header button, header summary, main a, main button, main summary, main select, footer a, [data-sticky-cta] button")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        if (!r.width || !r.height || st.visibility === "hidden" || el.closest("[aria-hidden=true], [inert], p")) return false;
        return r.height < 43.5 || r.width < 43.5;
      })
      .map((el) => `${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 24)}" ${Math.round(el.getBoundingClientRect().width)}×${Math.round(el.getBoundingClientRect().height)}`),
  );
}

/** Visible text smaller than 12 px. */
async function tinyText(page: Page) {
  return page.evaluate(() => {
    const out = new Set<string>();
    for (const el of document.querySelectorAll<HTMLElement>("header *, main *, footer *, [data-sticky-cta] *")) {
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      if (!hasText || el.closest("[aria-hidden=true], .sr-only") || !el.getBoundingClientRect().width) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 12) out.add(`${size}px "${el.textContent!.trim().slice(0, 24)}"`);
    }
    return [...out];
  });
}

for (const width of [320, 390]) {
  test.describe(`phone ${width}px`, () => {
    test.use({ ...phone, viewport: { width, height: width === 320 ? 640 : 844 } });

    test("every page fits, with thumb-sized taps and readable text", async ({ page }) => {
      for (const path of pages()) {
        await page.goto(path); // waits for "load"; production builds keep prefetching, so never wait for "networkidle"
        await page.waitForTimeout(500);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${path}: no sideways scroll`).toBe(true);
        expect(await smallTapTargets(page), `${path}: tap targets ≥ 44px`).toEqual([]);
        expect(await tinyText(page), `${path}: text ≥ 12px`).toEqual([]);
      }
    });
  });
}

test.describe("product page on a phone", () => {
  test.use({ ...phone, viewport: { width: 390, height: 844 } });

  test("sticky Place order bar appears when the main buttons scroll away", async ({ page }) => {
    await page.goto(`/p/${state().storefrontProduct.slug}`);
    const bar = page.locator("[data-sticky-cta]");
    const mainButton = page.locator("main").getByRole("button", { name: "Place order" });
    await mainButton.scrollIntoViewIfNeeded();
    await expect(bar).toHaveAttribute("aria-hidden", "true");
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(bar).toHaveAttribute("aria-hidden", "false");
    await expect(bar).toContainText("1,299");
    await expect(bar.getByRole("button", { name: "Place order" })).toBeInViewport();
    await expect(bar.getByRole("button", { name: "Ask", exact: true })).toBeInViewport();
  });

  test("main photo loads first; gallery has dots and a full-screen viewer with zoom", async ({ page }) => {
    await page.goto(`/p/${state().storefrontProduct.slug}`);
    const first = page.locator("main [data-index='0'] img");
    await expect(first).toHaveAttribute("fetchpriority", "high");
    await expect(first).toHaveAttribute("loading", "eager");

    await page.locator("main [data-index='0']").click();
    const viewer = page.getByRole("dialog");
    await expect(viewer).toBeVisible();
    await expect(viewer).toContainText("1 / 6");
    await viewer.getByRole("button", { name: "Zoom in" }).first().click();
    await expect(viewer.getByRole("button", { name: "Zoom out" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(viewer).toBeHidden();
  });

  test("font budget: at most 3 small font files", async ({ page }) => {
    const fonts: number[] = [];
    page.on("response", async (r) => {
      if (r.request().resourceType() === "font") fonts.push((await r.body().catch(() => Buffer.alloc(0))).length);
    });
    await page.goto(`/p/${state().storefrontProduct.slug}`);
    await page.waitForTimeout(2_000);
    expect(fonts.length).toBeLessThanOrEqual(3);
    expect(fonts.reduce((a, b) => a + b, 0)).toBeLessThan(90 * 1024);
  });
});

test.describe("search", () => {
  test.use({ ...phone, viewport: { width: 390, height: 844 } });

  test("finds products by name and suggests categories when nothing matches", async ({ page }) => {
    await page.goto("/");
    await page.locator("header").getByRole("link", { name: "Search" }).click();
    await page.getByRole("searchbox", { name: "Search products" }).fill("storefront linen");
    await page.getByRole("searchbox", { name: "Search products" }).press("Enter");
    await expect(page.locator("main")).toContainText(state().storefrontProduct.name);
    await page.goto("/search?q=zzqqxx");
    await expect(page.locator("main")).toContainText("Nothing matched");
    await expect(page).toHaveTitle(/Search/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});
