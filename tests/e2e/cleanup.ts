/**
 * Manual cleanup: `npm run test:e2e:cleanup` — removes all test data (TEST products/categories,
 * test-*@example.com users, their photo files and history rows from the last 24 hours).
 * Use it if a test run was interrupted or reported "cleanup incomplete".
 */
import { cleanupWithRetry, remainingTestData } from "./support/db";

async function main() {
  await cleanupWithRetry(new Date(Date.now() - 24 * 60 * 60_000).toISOString());
  console.log("Test data removed:", await remainingTestData());
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
