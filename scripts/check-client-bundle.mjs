#!/usr/bin/env node
/**
 * Fails the build if anything that looks like a secret ended up in files served to browsers.
 * Runs after `next build`. Scans .next/static (client JS/CSS) and, if present,
 * .open-next/assets (what Cloudflare serves publicly).
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { existsSync } from "node:fs";

const ROOTS = [".next/static", ".open-next/assets"].filter((d) => existsSync(d));

const PATTERNS = [
  { name: "Supabase secret key", re: /sb_secret_[A-Za-z0-9_-]{10,}/ },
  { name: "Supabase legacy service_role JWT", re: /eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]*c2VydmljZV9yb2xl/ },
  { name: "Server env var name", re: /SUPABASE_SECRET_KEY/ },
  { name: "Private key block", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

// Also catch the literal secret values from the build environment, whatever they look like.
const SECRET_ENV = ["SUPABASE_SECRET_KEY"];
for (const name of SECRET_ENV) {
  const v = process.env[name];
  if (v && v.length >= 12 && !v.endsWith("xxx")) {
    PATTERNS.push({ name: `value of ${name}`, re: new RegExp(v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) });
  }
}

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(p);
    else if (/\.(js|mjs|css|html|json|txt|map)$/.test(entry.name)) yield p;
  }
}

let leaks = 0;
let files = 0;
for (const root of ROOTS) {
  for await (const file of walk(root)) {
    files++;
    const text = await readFile(file, "utf8");
    for (const { name, re } of PATTERNS) {
      if (re.test(text)) {
        leaks++;
        console.error(`✘ ${name} found in public file: ${file}`);
      }
    }
  }
}

if (ROOTS.length === 0) {
  console.error("✘ No build output found. Run the build first.");
  process.exit(1);
}
if (leaks) {
  console.error(`\n✘ ${leaks} possible secret leak(s) in browser-facing files. Build blocked.`);
  process.exit(1);
}
console.log(`✓ Client bundle secret scan passed (${files} files in ${ROOTS.join(", ")}).`);
