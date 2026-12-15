import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";

/*
 * Test-only database helper. Uses the SECRET key (bypasses RLS) to create and remove test
 * data — it runs in Node on this laptop only, never in the app or the browser.
 * Rule: only ever touch rows named "TEST …" or users named test-*@example.com.
 */

/** Reserved fake mobile numbers for tests (+91 90000 000xx) — cleanup deletes anything using them. */
export const testPhone = (n: number) => `+9190000000${String(n).padStart(2, "0")}`;

export const AUTH_DIR = path.join(__dirname, "..", ".auth");
export const FIXTURES = path.join(__dirname, "..", "fixtures");
const STATE_FILE = path.join(AUTH_DIR, "state.json");

export interface TestState {
  startedAt: string;
  password: string;
  users: { admin: string; viewer: string };
  categories: { parent: string; child: string };
  storefrontProduct: { id: string; slug: string; name: string };
}

export function admin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("E2E tests need NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (from .env.local).");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function publicClient(accessToken?: string): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(accessToken && { global: { headers: { Authorization: `Bearer ${accessToken}` } } }),
  });
}

export const saveState = (s: TestState) => {
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
};
export const state = (): TestState => JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));

export const storageUrl = (p: string) =>
  `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/product-images/${p}`;

const pairFiles = (base: string | null | undefined) => (base ? [`${base}-600.webp`, `${base}-900.webp`, `${base}-1200.webp`] : []);
// Matches only test data: names "TEST …", slugs "test-…", /p/test-… links, test users.
const isTestText = (v: unknown) =>
  /TEST |"test-[a-z0-9-]+"|\/[pc]\/test-|test-(admin|viewer)@example\.com|\+9190000000\d\d/.test(JSON.stringify(v ?? ""));

/** Test data still in the database (should be all zeros after cleanup). */
export async function remainingTestData() {
  const sb = admin();
  const [p, c, u] = await Promise.all([
    sb.from("products").select("id", { count: "exact", head: true }).like("name", "TEST %"),
    sb.from("categories").select("id", { count: "exact", head: true }).like("name", "TEST %"),
    sb.auth.admin.listUsers({ perPage: 1000 }),
  ]);
  if (p.error || c.error || u.error) throw new Error("Couldn't reach the database to check test data.");
  const users = (u.data?.users ?? []).filter((x) => /^test-.*@example\.com$/.test(x.email ?? "")).length;
  return { products: p.count ?? 0, categories: c.count ?? 0, users };
}

/**
 * Cleanup that is safe on a flaky connection: runs `cleanupTestData`, then checks nothing is left,
 * retrying up to 3 times. Throws (loudly) if test data still remains.
 */
export async function cleanupWithRetry(since?: string) {
  let last: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await cleanupTestData(since);
      const left = await remainingTestData();
      if (!left.products && !left.categories && !left.users) return;
      last = new Error(`test data left: ${JSON.stringify(left)}`);
    } catch (e) {
      last = e;
    }
    await new Promise((r) => setTimeout(r, 5_000 * attempt));
  }
  throw new Error(`E2E cleanup incomplete (${last instanceof Error ? last.message : last}). Run: npm run test:e2e:cleanup`);
}

/**
 * Deletes ALL test data: TEST products/categories (+ their photo files, unless a real row
 * uses the same file), test redirects, test users, and the history (audit) rows they made.
 */
export async function cleanupTestData(since?: string) {
  const sb = admin();

  const { data: prods } = await sb.from("products").select("id, product_images(storage_path)").like("name", "TEST %");
  for (const p of prods ?? []) {
    const paths = (p.product_images as { storage_path: string }[]).map((i) => i.storage_path);
    const { data: shared } = await sb.from("product_images").select("storage_path")
      .in("storage_path", paths.length ? paths : ["-"]).neq("product_id", p.id);
    const sharedSet = new Set((shared ?? []).map((s) => s.storage_path));
    const own = paths.filter((x) => !sharedSet.has(x)).flatMap(pairFiles);
    if (own.length) await sb.storage.from("product-images").remove(own);
    await sb.from("products").delete().eq("id", p.id);
  }

  const { data: cats } = await sb.from("categories").select("id, image_path").like("name", "TEST %").order("depth", { ascending: false });
  for (const c of cats ?? []) {
    const { error } = await sb.from("categories").delete().eq("id", c.id);
    if (!error) await sb.storage.from("product-images").remove(pairFiles(c.image_path));
  }

  // Test inquiries + contacts: TEST products, or the reserved test number range +91 90000 000xx.
  await sb.from("inquiries").delete().like("product_name", "TEST %");
  await sb.from("inquiries").delete().like("phone_e164", "+9190000000%");
  await sb.from("contacts").delete().like("phone_e164", "+9190000000%");

  // Home page sections made by the tests (their words contain "TEST ") + their uploaded photos.
  const { data: sections } = await sb.from("home_sections").select("id, type, content");
  for (const sec of (sections ?? []).filter((x) => x.type !== "hero" && isTestText(x.content))) {
    const photos = ((sec.content as { photos?: ({ kind: string; path?: string } | null)[] }).photos ?? [])
      .flatMap((ph) => (ph?.kind === "upload" && ph.path ? pairFiles(ph.path) : []));
    if (photos.length) await sb.storage.from("product-images").remove(photos);
    await sb.from("home_sections").delete().eq("id", sec.id);
  }

  // Menu links made by the tests (D39). Links to TEST categories go with the category.
  await sb.from("menu_items").delete().like("label", "TEST %");
  await sb.from("redirects").delete().like("from_path", "/p/test-%");
  await sb.from("redirects").delete().like("from_path", "/c/test-%");

  const { data: users } = await sb.auth.admin.listUsers({ perPage: 1000 });
  for (const u of users?.users ?? []) if (/^test-.*@example\.com$/.test(u.email ?? "")) await sb.auth.admin.deleteUser(u.id);

  // History rows created by the tests (identified by their TEST names, or links to TEST products).
  if (since) {
    const { data: rows } = await sb.from("audit_log").select("id, entity_type, entity_id, before, after").gte("at", since);
    const testRows = (rows ?? []).filter((r) => isTestText([r.before, r.after]));
    const testIds = new Set(testRows.map((r) => r.entity_id));
    const linked = (rows ?? []).filter((r) => {
      const v = (r.after ?? r.before ?? {}) as Record<string, string>;
      return testIds.has(v.product_id) || testIds.has(v.category_id) || testIds.has(v.edit_id) || testIds.has(v.inquiry_id) || testIds.has(v.section_id);
    });
    const ids = [...new Set([...testRows, ...linked].map((r) => r.id))];
    for (let i = 0; i < ids.length; i += 200) await sb.from("audit_log").delete().in("id", ids.slice(i, i + 200));
  }
}
