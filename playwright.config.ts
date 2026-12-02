import { loadEnvConfig } from "@next/env";
import { defineConfig, devices } from "@playwright/test";
import fs from "node:fs";

/*
 * End-to-end tests (real browser → real app → the Supabase test database, decision D21).
 * Every test creates its own clearly named data ("TEST …", test-*@example.com) and the
 * global teardown deletes it again. Your real products and categories are never touched.
 *
 *   npm run test:e2e   → if your `npm run dev` for THIS project is running (any port), tests it;
 *                        otherwise starts a dev server on http://localhost:3100 and tests that
 *   E2E_BASE_URL=http://localhost:3000 npm run test:e2e   → test a specific address
 *   E2E_BASE_URL=http://localhost:8787 npm run test:e2e   → against `npm run preview` (Cloudflare runtime)
 */
loadEnvConfig(process.cwd()); // reads .env.local (Supabase URL + keys)

const E2E_PORT = 3100;

/** The address of this project's running `next dev`, if any (Next.js allows only one per folder). */
function runningDevServer(): string | undefined {
  try {
    const lock = JSON.parse(fs.readFileSync(".next/dev/lock", "utf8")) as { pid: number; appUrl: string };
    process.kill(lock.pid, 0); // throws if that process is gone
    return lock.appUrl;
  } catch {
    return undefined;
  }
}

const existing = process.env.E2E_BASE_URL ?? runningDevServer();
const baseURL = existing ?? `http://localhost:${E2E_PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  // One worker, in file order: the tests share one database, so they run one after another.
  workers: 1,
  fullyParallel: false,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  globalSetup: "./tests/e2e/global-setup.ts",
  globalTeardown: "./tests/e2e/global-teardown.ts",
  use: {
    baseURL,
    // Use the Chrome already installed on this laptop (CI installs its own Chromium).
    channel: process.env.CI ? undefined : "chrome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chrome", use: { ...devices["Desktop Chrome"], channel: process.env.CI ? undefined : "chrome" } }],
  webServer: existing
    ? undefined
    : {
        // Own port: something else may be using :3000 on this laptop.
        command: `npx next dev --port ${E2E_PORT}`,
        url: `${baseURL}/admin/login`,
        reuseExistingServer: true,
        timeout: 180_000,
      },
});
