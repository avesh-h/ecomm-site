import { cleanupTestData, state } from "./support/db";

/** Runs once after all tests: deletes every piece of test data (and its history rows). */
export default async function globalTeardown() {
  let since: string | undefined;
  try { since = state().startedAt; } catch { /* setup never finished */ }
  await cleanupTestData(since);
}
