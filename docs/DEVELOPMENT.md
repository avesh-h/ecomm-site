# Development Guide

> How to work on this project day to day, and the conventions that keep it secure.
> Read [`SPEC.md`](SPEC.md) for what/why and [`ROADMAP.md`](ROADMAP.md) for progress.

## 1. Where the code lives & git

- **Project folder:** `/home/siddharth/aws-learning/ecomm`. Always work, run and commit **here**.
  - A Paradev worktree copy exists at `~/.paradev/worktrees/ecomm/...`. It is not the project. If it's used, keep it fast-forwarded to `main` (`git merge --ff-only main`).
- **Branch:** commit directly to **`main`**. No feature branches, no PRs. This is a solo project.
- **Remote:** `git@github-personal:avesh-h/ecomm-site.git`. The `github-personal` SSH alias authenticates as the personal account `avesh-h`.
  - Plain `github.com` on this laptop is the owner's *work* account; don't use it.
  - The `gh` CLI is also logged in as the work account (read-only on this repo). Never log it out or replace it, and don't use `gh` to write to this repo.
- **Commit identity (repo-local):** `avesh-h <aveshhasanfatta1155@gmail.com>`.
- After pushing, check that the GitHub Actions run is green: `gh run list -R avesh-h/ecomm-site --limit 3` (read access works).

## 2. Daily workflow

```bash
cd ~/aws-learning/ecomm
npm run dev                        # http://localhost:3000
# …make changes…
npm run lint && npm run typecheck
npm run preview                    # only when touching server/admin/proxy code → http://localhost:8787 (workerd)
git add -A && git commit -m "…" && git push origin main
```
- Update the **checkboxes in `docs/ROADMAP.md`** in the same commit as the work they describe.
- If `typecheck` complains about missing `src/app/.../page.js` files after files moved, delete the stale generated types (`rm -rf .next/dev/types .next/types`) and re-run.

## 3. Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Next.js dev server |
| `npm run lint` / `npm run typecheck` | ESLint / `next typegen` + `tsc --noEmit` |
| `npm run cf:build` | OpenNext build for Cloudflare + client-bundle secret scan |
| `npm run preview` | `cf:build`, then serve in the local Cloudflare runtime (port 8787) |
| `npm run cf:kv-cleanup` | Delete old page-cache copies (other builds) from Cloudflare KV, max 900/run, only if the local build is the live one. Runs at the end of `npm run deploy` |
| `npm run deploy` | Build with the production URL (`PROD_SITE_URL`, default workers.dev) + **indexable** (`PROD_SITE_INDEXABLE`, default true, D33), scan, deploy to Cloudflare (needs `wrangler login`) |
| `npm run test:e2e` | Browser tests (Playwright). If your `npm run dev` for this project is running (any port — read from `.next/dev/lock`), it tests that; otherwise it starts one on **http://localhost:3100**. `E2E_BASE_URL=http://localhost:8787` tests the Cloudflare runtime (`npm run preview`) |
| `npm run test:e2e:report` | Opens the HTML report of the last test run (screenshots + traces of failures) |
| `npm run test:e2e:cleanup` | Removes all test data by hand (if a run was interrupted or reported "cleanup incomplete") |
| `npm run images:backfill` | Adds any missing 900 px photo files (safe, only adds). **Run before every deploy** until all photos are uploaded with the new admin |
| `node scripts/scrape-watchhouse.mjs 20` | **Trial:** copies the first N products of a friend's CartPe store into `imports/watchhouse11/` (products.json + max 2 photos each; reads pages like a visitor, slowly; resumes). `imports/` is git-ignored |
| `npm run import:products` | **Demo:** adds `imports/watchhouse11/products.json` to Supabase in ONE **hidden category "Demo Watches"** (slug `test-watches`). Products are Active but the hidden category keeps them off the website, search, home sections and sitemap — **never make that category visible**. Price +20% (rounded to ₹10); their price, link and SKU in the private sourcing panel; photos made like admin uploads. Re-runs skip what's there. `npm run import:products -- --remove` deletes all of it (products, photos, category). The category isn't named "TEST …" so browser-test clean-up doesn't touch (or get stuck on) it |
| `npm run admin:create-owner` | One-time owner account creation (already done on storefront-prod) |

## 4. Database work (Supabase)

**Until launch, `storefront-prod` doubles as the test database** (decision D21). Test directly against it. There's no local Docker copy.

- Migrations: `supabase/migrations/*.sql`. Tests: `supabase/tests/database/*.test.sql` (pgTAP, run inside a transaction that is rolled back). The test switches to the `postgres` role and empties the tables **inside its transaction** first, so it works next to real data; the final `rollback` restores everything.
- In agent shells, remote CLI commands need `--yes` (consent) and sometimes a retry: the test runner's Docker container occasionally fails DNS ("could not translate host name").
- **Every** schema change goes through a new migration; never edit an applied migration.

```bash
npx supabase migration new <name>      # create file, write SQL (or create supabase/migrations/<UTC yyyymmddhhmmss>_<name>.sql yourself)
wc -l supabase/migrations/*<name>.sql  # ⚠️ make sure it is NOT empty before pushing (an empty one was once recorded as applied;
                                       #    fixed with `npx supabase migration repair --status reverted <version> --remote`)
npx supabase db push --remote --dry-run         # preview
npx supabase db push --remote                   # apply (CLI is linked to storefront-prod)
npx supabase test db --remote          # run pgTAP tests against it (rolled back)
# (pgTAP runs in a container: Docker Desktop must be running. If `npx supabase` asks for a login, the global `supabase` CLI works: `supabase db push`, `supabase test db --linked`.)
```

**Test data rules:**
- Browser and e2e tests may create data, but only clearly named test data: staff `test-<role>@example.com`, categories or products prefixed `TEST `.
- **Delete it afterwards:** auth users, staff rows, categories, products and storage files.
- Never touch anything not created by the test.
- Mind the sign-in rate limit (30 sign-ins per 5 minutes per IP).

**Before launch:** create a fresh Supabase project (Mumbai), apply all migrations, create the owner, and switch the keys. This project then stays as the test database.

**Grants:** the project was created with automatic API grants **off**, so new tables get no privileges at all.
- Default privileges already give `service_role` access to future tables (migration `20261130110650`).
- `anon`/`authenticated` must be granted explicitly per table, plus RLS policies.

**Quick check (public must be denied on private tables):**
```bash
set -a; . ./.env.local; set +a
for t in staff products inquiries storefront_products; do
  curl -s -o /dev/null -w "$t %{http_code}\n" -H "apikey: $NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/$t?limit=1"
done   # expect 401 401 401 200
```

## 5. Code map

```
src/
  app/
    layout.tsx                 root: fonts, metadata, noindex switch
    (store)/                   public storefront (static/ISR) — layout adds header, footer, theme script
      page.tsx                 home — renders the sections from Admin → Content → Home page (lib/home + components/store/home-sections.tsx)
      c/[...path]/page.tsx     category pages (any depth); also page 2+ at /c/<path>/page/<n> (D38, lib/catalog/pagination.ts + components/store/pagination.tsx)
      p/[slug]/                product page + variant picker & sticky bar (product-actions.tsx), gallery.tsx, photo-viewer.tsx (loaded on tap), share-buttons.tsx (WhatsApp / Instagram / Copy link)
      search/page.tsx          search results (noindex)
      p/[slug]/inquiry-sheet.tsx + inquiry-actions.ts   inquiry sheet (loaded on tap) + public server action
      edits/[slug]/page.tsx    collections
      offline/                 PWA offline page (noindex, static) + saved-pages.tsx ("Saved on this device" list, Try again)
    admin/                     private admin (always dynamic, nonce CSP)
      layout.tsx               admin theme script (with nonce), noindex
      actions.ts               signIn / signOut server actions
      login/                   login page + form
      (panel)/                 signed-in area: layout (sidebar), dashboard, account/password, no-access
        categories/            tree list, new/, [id]/ (edit + delete), actions.ts, category-form, image-input
        staff/                 owner only: list + role guide, new/, [id]/ (edit, access on/off, reset password), actions.ts (auth accounts via the secret key)
        inquiries/             orders & inquiries: list + type tabs + filters, [id]/ (detail, status buttons per type, Switch to order, note-form, delete-form), bulk-delete-form.tsx (tick boxes + Delete selected, D40), actions.ts (runs as the staff member, so history records who; deleteInquiries needs `inquiries.delete` = owner/admin)
        settings/              site settings (owner/admin): default WhatsApp number
        content/               Admin → Content hub (D39): page.tsx (3 cards), header/ (header menu), footer/ (words form + 2 link lists),
                               links/new?menu=, links/[id] (add/edit a link: link-form), menu-list.tsx (↑↓, hide, edit, delete), actions.ts
        content/home/          Home page manager (D35): section list (drag + ↑↓, show/hide, delete), new/?type=, [id]/ edit, section-form,
                               pickers (products / categories), photo-slot (upload or product photo), actions.ts
        products/              list (search/filters), new/, [id]/ (edit + delete), actions.ts, product-form, photo-manager,
                               variants-editor, sourcing-panel + sourcing-actions (🔒 private supplier/cost data)
    robots.ts, sitemap.ts (every live page + photos), not-found.tsx, global-error.tsx (last-resort page)
    favicon.ico (16/32/48), icon.svg (browser tab), apple-icon.png (180), manifest.ts (install as an app, D36; icons in public/icons/) · admin.webmanifest/route.ts (the separate "Saar Admin" app, D41; linked only from admin/layout.tsx; icons public/icons/admin-*.png = the rings on #1c1b17) · iPhone tags: `appleWebApp` in layout.tsx
    (store)/error.tsx, admin/(panel)/error.tsx   "couldn't load this, try again" pages (components/error-view.tsx)
  components/
    store/                     home-sections (hero, categories, products, spotlight, quote blocks), header (search/WhatsApp, offline line), pwa.tsx (registers the service worker + OfflineNotice), footer, product card/plate, price, rupee (PriceText), breadcrumbs, reveal observer, theme toggle, preload-resources
    admin/                     field inputs, password-field (eye button), sidebar, nav config, fit-toggle (photo framing), google-preview, submit-button (locks while sending)
    auto-close-menu.tsx        <details> drop-down that closes on link tap, outside tap, Back, Escape (store + admin phone menus)
    brand-mark.tsx             the twin-bangles mark (inline SVG, accent colour; used in the store header and admin)
    toaster.tsx                bottom messages: `?toast=<code>` from a redirect, or showToast() in client code
    theme-script.tsx           pre-paint light/dark script (nonce optional)
  lib/
    (public/sw.js = the PWA service worker, plain JS; public/_headers = Cloudflare headers for static files incl. sw.js)
    catalog/                   storefront data layer: types, supabase-source.ts (reads storefront_* views), queries (index.ts), search.ts,
                               variant-axes.ts (restores option order — JSON doesn't keep key order)
    auth/                      roles.ts (capabilities), staff.ts (requireStaff DAL)
    admin/                     pricing.ts (source price + margin → price, D37) · admin data loaders (categories.ts, products.ts, sourcing.ts + loadProductPricing, inquiries.ts, staff.ts — server-only) · product-options.ts,
                               sourcing-options.ts, inquiry-options.ts, staff-options.ts (shared choices/labels, temporary passwords) · money.ts (₹ input ↔ paise) · revalidate.ts (refresh storefront after saves)
                               variants.ts (combinations, option keys) · time.ts (India-time ↔ ISO for scheduling)
    supabase/                  browser.ts, server.ts (user session, RLS), public.ts (storefront: no cookies, views only), admin.ts (SECRET key, bypasses RLS)
    security/headers.ts        storefront CSP + security headers
    images/                    loader.ts (next/image loader) · storage.ts (Supabase image URL) · resize.ts (browser 4:5 WebP resize) · upload.ts (server: check + upload + remove)
    home/                      schema.ts (section types + Zod content rules, shared by admin and website) · index.ts (server-only: reads storefront_home_* views → ready blocks)
    slug.ts                    slugify + slug rule
    seo/structured-data.tsx    JSON-LD builders (Product, BreadcrumbList, ItemList, Organization, WebSite) + absUrl() + <JsonLd>
    toasts.ts                  the fixed toast messages + withToast(path, code) for server-action redirects
    text.ts                    cleanLine / cleanMultiline: strip invisible characters from public input
    use-keep-values.ts         useSubmitKeepingValues: submit a useActionState form without React clearing it
    admin/form-errors.ts       fixFieldsMessage: top-of-form summary that also spells out hidden-field errors
    phone.ts                   phone normalising (Indian 10-digit → +91…), E.164 check, prettyPhone, waDigits
    inquiry-routing.ts         which WhatsApp number gets a product's inquiry (product → categories → site default)
    inquiries/create.ts        saves a public order/inquiry (spam limits, sold-out check, contact, wa.me message) — secret key, server-only
    env.public.ts / env.server.ts, format.ts, site.ts (brand name — working name "Saar")
  proxy.ts                     /admin only: nonce CSP, noindex, session refresh
supabase/migrations, supabase/tests   schema + security tests
scripts/                       check-client-bundle.mjs, create-owner.mjs
```

## 6. Conventions (must follow)

**Security**
- Every admin page **and** every server action starts with `await requireStaff("<capability>")`. Never rely on the layout or on `proxy.ts` alone.
- Use `createSupabaseServerClient()` (the user's session, RLS enforced) by default.
- Use `createSupabaseAdminClient()` (secret key, **bypasses RLS**) only after `requireStaff`, only on the server, and return only the fields you need. The single public exception is inquiry saving (`src/lib/inquiries/create.ts`, see AGENTS.md).
- The storefront reads **only** the `storefront_*` views. Never query base tables from public code, never expose `product_sourcing`, and never return a price when `price_mode` isn't `show` (the views already null it).
- Validate every input with Zod on the server (`safeParse`, never `parse`, which throws). Give every limit a human message. Give generic error messages for auth failures.
- **Errors & messages (D31):** check `error` on every Supabase call; for updates/deletes add `.select("id").maybeSingle()` to know a row changed. A failed read must **throw** (the `error.tsx` page shows "try again"), never return empty/null. Plain `<form action>` actions redirect with `withToast(path, code)`; add new codes to `src/lib/toasts.ts`. `useActionState` forms use `onSubmit={useSubmitKeepingValues(action)}` and a pending button. Plain-form buttons use `<SubmitButton>`.
- **Public input:** clean names/messages with `src/lib/text.ts`. Inquiry spam limits live in `createInquiry` **and** the `inquiries_spam_guard` trigger. Keep both in sync.
- **Header menu + footer (D39):** the website reads them via `src/lib/site-content/index.ts` (`getMenu`, `getFooterContent`, public views only); shared rules in `site-content/schema.ts`; admin loaders in `src/lib/admin/content.ts`. Menu links are rendered by `components/store/menu-link.tsx` (`https://` → new tab). A new category is NOT added to the header by itself. Tests that add links must name them `TEST …` (clean-up deletes them).
- **Home page sections (D35):** a section's words live in `home_sections.content` (JSON). Always read it through `parseContent()` (`src/lib/home/schema.ts`), never raw: unreadable rows are skipped, not shown. Adding a field = add it to the Zod schema (with a default, so old rows still parse), the form and `rawContent()` in `admin/(panel)/content/home/actions.ts`. Hand-picked items go through the `set_home_section_items` database function (all-or-nothing). Uploaded section photos live under `home/` in the image bucket and are deleted when replaced or when the section is deleted.
- **Category pages (D38):** 24 per page (`PAGE_SIZE` in `src/lib/catalog/pagination.ts`). `getCategoryPage` asks the database for one page (`storefront_category_page`: ids + total) and loads only those products. Page links are path-based (`categoryPageHref`) — never `?page=`, which would make the page uncached. A category can't use the slug `page`.
- **Prices (D37):** our price is `products.price_paise` — never add a second "our price" column. Source price + margin live in `product_pricing` (🔒 catalog roles only, like sourcing; never in a storefront view). The maths is in `src/lib/admin/pricing.ts` (`priceFromMargin` rounds to ₹10, `resolvePricing` keeps the typed margin only if the price still matches it). Margin always means "on top of the source/cost price".
- **Category margins (D42):** `category_pricing` (🔒) + `product_pricing.follows_category`. The bulk re-price lives in the database: `category_margin_changes(category, margin)` (preview rows), `category_margin_fingerprint` and `apply_category_margin(category, margin, fingerprint)` (one transaction, security invoker so RLS applies, refuses a stale preview with `stale_preview`). Its rounding must stay identical to `priceFromMargin` (whole-number maths: `round(source × (10000 + margin×100) / 10⁷) × 1000`). `categoryMargin()` in `pricing.ts` walks up the parents; `saveProduct` works out a following product's price on the server and ignores the submitted one. UI: `categories/[id]/margin-panel.tsx` + `categories/margin-actions.ts`.
- **Orders vs inquiries (D34):** `inquiries.intent` is `order` or `inquiry`. Which statuses fit each type lives in `STATUSES_FOR` (`src/lib/admin/inquiry-options.ts`) **and** the database check `inquiries_status_fits_intent`. Keep both in sync. Order → inquiry is refused by a trigger. Adding a status needs its own migration (`alter type … add value` can't be used in the same migration that adds it).
- New roles or permissions: update `src/lib/auth/roles.ts` **and** the RLS policies, and add pgTAP tests.

**PWA / service worker (D36)** — `public/sw.js`
- Two apps (D41): the shop (`/manifest.webmanifest`, scope `/`) and the admin (`/admin.webmanifest`, scope `/admin`, linked from `src/app/admin/layout.tsx` metadata, which replaces the shop manifest/iPhone tags on admin pages). The admin manifest sits **outside** `/admin` so the browser can fetch it without cookies (the proxy only runs on `/admin`). The "Install app" button is `src/components/admin/install-app.tsx`. Keep `/admin` out of `sw.js`: the admin app must never store private data offline.
- Rules: pages **network-first** (save a copy, use it only when the internet doesn't answer); `/_next/static/*`, `/icons/*` and Supabase catalogue photos **cache-first**; everything else passes straight through. Never handle `/admin`, `/api`, non-GET or `?query` URLs, and never save anything personal.
- Cache-first is only safe for files whose **name changes when the content changes** (hashed build files, photos with random upload names). If photos are ever overwritten in place, switch them to stale-while-revalidate.
- Changing the caching rules or what gets saved → bump `VERSION` in `sw.js` (old caches are deleted on activate). Plain code fixes don't need a bump: browsers re-check `/sw.js` every visit (`updateViaCache: "none"` + `no-store` in `public/_headers`) and the new one takes over at once (`skipWaiting` + `clients.claim`).
- The worker only registers in **production builds**. Test it with `npm run preview` + `E2E_BASE_URL=http://localhost:8787 npx playwright test tests/e2e/pwa.spec.ts`. In Chrome DevTools → Application you can see the worker, its caches and an "Offline" switch. Playwright's `setOffline` doesn't reach the worker's own requests, so the test also blocks them with `context.route`.
- Saved pages served offline are stamped `<html data-saved-copy="/path">` so `OfflineNotice` shows even when the phone still claims to be online. Keep `suppressHydrationWarning` on `<html>`.
- Stuck worker on a device? DevTools → Application → Service workers → Unregister (and Storage → Clear site data). Emergency for everyone: deploy a `sw.js` whose `activate` deletes all `saar-*` caches and calls `self.registration.unregister()`.

**Next.js 16**
- This Next.js version differs from older training data. Read `node_modules/next/dist/docs/` before using an API (see `AGENTS.md`).
- `cacheComponents` is **off** (OpenNext doesn't fully support it). Use static generation, ISR, `unstable_cache` and `revalidateTag`.
- `forbidden()` and `unauthorized()` are experimental, so don't use them. Redirect to `/admin/no-access` instead.
- `params` is a Promise. Use the global `PageProps<"/route">` and `LayoutProps<"/route">` helpers.

**Design**
- Use the design tokens in `src/app/globals.css` (`bg-paper`, `text-ink`, `text-ink-soft`, `border-line`, `font-serif`, `.eyebrow`, `.btn`, `.link-quiet`).
- Motion stays slow and soft. Add `data-reveal` for scroll reveal, but never on LCP elements (hero headline, first product image).
- Images are 4:5 and go through `ProductPlate` with a correct `sizes` value. Alt text is required.
- **Uploads:** the browser prepares photos with `prepareImage()` / `resizeTo45Webp()` (`src/lib/images/resize.ts`): three files `<base>-600.webp` (≤ 120 KB), `<base>-900.webp` (≤ 200 KB) and `<base>-1200.webp` (≤ 300 KB), framing `fill` or `fit`, refuses photos that would be enlarged > 1.2×, and returns the main colour (`tone`, saved as `product_images.tone` / `categories.image_tone`). The bucket only accepts WebP ≤ 300 KB. A server action checks the real WebP bytes and uploads them (helpers in `src/lib/images/upload.ts`) with the user's session (Storage RLS: catalog roles only). The database stores only `<base>`, and `storageImageBase()` plus the loader build the URL. Delete old files when an image is replaced. Server-action body limit: 3 MB (`next.config.ts`); the product form refuses saves with more than ~2.7 MB of new photos.
- **Mobile first (D27):** tap targets ≥ 44 px (`min-h-11`/`size-11`), text ≥ 12 px (`.eyebrow` is 12 px — don't shrink it with `text-[10px]` on the storefront), no sideways scroll at 320 px. `tests/e2e/mobile.spec.ts` enforces this.
- **Photos that are visible first** (main product photo, first category tiles, first 2 grid cards): pass `priority` to `ProductPlate`/`ProductGrid` (`priorityCount`). It sets `loading="eager"` + `fetchPriority="high"` (Next 16 deprecates `<Image priority>`). Everything else stays lazy.
- **Fixed elements** inside page content (e.g. the sticky Place order bar) must be portalled to `<body>`: the page-entrance animation on `<main>` makes `position: fixed` relative to `<main>` otherwise.
- **Prices in the serif font:** use `<PriceText>` (`src/components/store/rupee.tsx`) so the ₹ comes from the body font (avoids an extra 33 KB font file).
- **Fonts:** one variable display font, body regular only, display italic not preloaded (`src/app/layout.tsx`). Adding a weight/style costs mobile load time — measure first.
- **New photo size?** Update `IMAGE_SIZES` (resize.ts), `upload.ts`, `loader.ts`, `next.config.ts` `deviceSizes`, and run a backfill like `scripts/images-backfill.mjs` before deploying.

**Testing before pushing**
- Run lint and typecheck. Run `npm run test:e2e` for any app change (and with `E2E_BASE_URL=http://localhost:8787` after `npm run preview` for server/admin changes). Run pgTAP for database changes.
- For UI, also take screenshots at desktop and phone sizes.

**Browser tests (Playwright, `tests/e2e/`)**
- `playwright.config.ts` loads `.env.local`, uses the installed Chrome (`channel: "chrome"`), runs **one test at a time** (shared database).
- `global-setup.ts` removes leftovers, creates `test-admin@example.com` / `test-viewer@example.com`, `TEST Fabrics › TEST Lace` and a live `TEST Storefront Linen` product (6 photos), then signs in once per role (`tests/e2e/.auth/`, git-ignored).
- Test inquiries use the reserved numbers **+91 90000 000xx** (`testPhone()`); cleanup deletes inquiries/contacts with those numbers or `TEST …` products.
- `global-teardown.ts` → `cleanupWithRetry()` (`support/db.ts`) deletes every `TEST …` product/category, their photo files, `/p/test-…` redirects, test users **and** the history rows they created, then **checks nothing is left** (3 tries — the Supabase connection from this laptop sometimes drops). Real data is never touched.
- **Owner-only pages** are tested with a short-lived session for the real owner (`tests/e2e/support/owner.ts`): a one-time sign-in link made with the secret key (no email sent, owner's password and data untouched), and only that session is signed out afterwards. There can only be one owner, so there's no test owner.
- Files: `seo.spec.ts` (structured data, sitemap, share photo), `feedback.spec.ts` (toasts, kept form values, quick 404s, offline inquiry), `staff.spec.ts` (add staff, first sign-in, role change, reset password, access off/on, owner-only), `home-sections.spec.ts` (Admin → Home page: add, pick products, reorder by arrows and drag, hide/show, edit, bad links, photo upload, delete, viewer blocked), `inquiries-admin.spec.ts` (Admin → Inquiries: list, filters, status history, notes, order/inquiry tabs, order statuses, Switch to order, viewer blocked), `inquiry.spec.ts` (sheet: call back, WhatsApp on phone/desktop, variant, Place order with quantity, spam checks), `inquiry-routing.spec.ts` (routing rule, Settings, category/product numbers, header link), `mobile.spec.ts` (phone widths, tap/text sizes, sticky bar, viewer, search, font budget), `auth.spec.ts` (roles), `products.spec.ts` (admin flow, runs in order), `photos.spec.ts` (photo rules), `sourcing.spec.ts` (private sourcing + leak checks), `pagination.spec.ts` (category pages of 24, page addresses, sitemap), `content.spec.ts` (Admin → Content hub, header menu links, footer words + links, viewer blocked), `variants-stock-seo.spec.ts` (variants, stock, SEO, scheduling), `storefront.spec.ts` (public pages, phone gallery, data safety). Test photos live in `tests/e2e/fixtures/`.
- Against Cloudflare (`:8787`) pages are ISR-cached for up to ~1 minute, so tests that change data and then check the website poll (`expect.poll`) instead of expecting an instant change.
- Port 3100, not 3000: another project on this laptop may be using :3000 (the tests once hit a different app there). Next.js allows only one `next dev` per project folder, which is why the tests reuse yours when it's running.
- **Add a test:** create `tests/e2e/<area>.spec.ts`; sign in with `test.use({ storageState: asAdmin })` (`support/fixtures.ts`); name any data you create `TEST …` (slugs `test-…`) so cleanup finds it; check the database with `admin()` from `support/db.ts` when the UI isn't enough.
- Not in GitHub CI yet: it would need the test database keys as GitHub secrets (see ROADMAP → Ops).
- When testing admin login repeatedly, remember Supabase rate-limits sign-ins (30 per 5 minutes per IP).
- Next.js renders a hidden `role="alert"` route announcer on every page, so scope test selectors to `main`.
