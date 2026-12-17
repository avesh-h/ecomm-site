#!/usr/bin/env node
/**
 * Removes OLD page-cache copies from the Cloudflare KV store (NEXT_INC_CACHE_KV).
 *
 * Why: every deploy saves the whole site's pages under a new build id
 * ("incremental-cache/<buildId>/…"), and OpenNext never deletes the previous ones. They are
 * never read again, but they fill the 1 GB free storage over time.
 *
 * Safety:
 *  - It only deletes keys of builds OTHER than the one in .next/BUILD_ID, and first checks that
 *    this build is the one live on the website. If not (e.g. you only ran `npm run preview`), it stops.
 *  - At most 900 deletions per run: the free plan allows 1,000 KV deletes a day. If more are left,
 *    just run it again tomorrow (`npm run cf:kv-cleanup`); it also runs after every `npm run deploy`.
 *  - It never makes a deploy fail: any problem is printed as a warning and it exits 0.
 *
 * Needs the same Cloudflare login as deploying (wrangler login, or CLOUDFLARE_API_TOKEN in CI).
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const MAX_PER_RUN = 900;
const SITE = (process.env.PROD_SITE_URL || "https://shop.saar-store.workers.dev").replace(/\/$/, "");
const PREFIX = "incremental-cache/";

const warn = (msg) => {
  console.warn(`⚠ KV clean-up skipped: ${msg}`);
  process.exit(0);
};

const wrangler = (args) =>
  execFileSync("npx", ["wrangler", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });

try {
  const config = readFileSync("wrangler.jsonc", "utf8");
  const namespaceId = config.match(/"binding":\s*"NEXT_INC_CACHE_KV",\s*"id":\s*"([0-9a-f]{32})"/)?.[1];
  if (!namespaceId) warn("couldn't find the NEXT_INC_CACHE_KV id in wrangler.jsonc");

  let buildId;
  try {
    buildId = readFileSync(".next/BUILD_ID", "utf8").trim();
  } catch {
    warn("no .next/BUILD_ID (build first)");
  }
  if (!/^[\w-]+$/.test(buildId)) warn("odd build id");

  // Is this build the live one? Its build manifest only exists on the site if so. Retry a few
  // times right after a deploy while Cloudflare switches over.
  let live = false;
  for (let i = 0; i < 6 && !live; i++) {
    if (i) await new Promise((r) => setTimeout(r, 5000));
    const res = await fetch(`${SITE}/_next/static/${buildId}/_buildManifest.js`, { method: "HEAD" }).catch(() => null);
    live = res?.ok ?? false;
  }
  if (!live) warn(`build ${buildId} isn't the one live on ${SITE}, so nothing was deleted`);

  const keys = JSON.parse(wrangler(["kv", "key", "list", "--namespace-id", namespaceId, "--remote", "--prefix", PREFIX]));
  const old = keys.map((k) => k.name).filter((name) => name.startsWith(PREFIX) && !name.startsWith(`${PREFIX}${buildId}/`));
  const keep = keys.length - old.length;
  if (old.length === 0) {
    console.log(`✓ KV clean-up: nothing old to remove (${keep} keys for the live build ${buildId}).`);
    process.exit(0);
  }

  const batch = old.slice(0, MAX_PER_RUN);
  const dir = mkdtempSync(path.join(tmpdir(), "kv-cleanup-"));
  try {
    const file = path.join(dir, "keys.json");
    writeFileSync(file, JSON.stringify(batch));
    wrangler(["kv", "bulk", "delete", file, "--namespace-id", namespaceId, "--remote", "--force"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const left = old.length - batch.length;
  console.log(
    `✓ KV clean-up: removed ${batch.length} old cache keys (kept ${keep} for the live build ${buildId}).` +
      (left ? ` ${left} old keys left — run \`npm run cf:kv-cleanup\` again tomorrow (free limit: 1,000 deletes a day).` : ""),
  );
} catch (e) {
  warn(e instanceof Error ? e.message.split("\n")[0] : String(e));
}
