import { cleanupWithRetry, state } from "./support/db";

/** Runs once after all tests: deletes every piece of test data (and its history rows), and checks it's gone. */
export default async function globalTeardown() {
  let since: string | undefined;
  try { since = state().startedAt; } catch { /* setup never finished */ }
  await cleanupWithRetry(since);
}
