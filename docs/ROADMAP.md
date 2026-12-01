# Roadmap & Progress

> **Single source of truth for progress.** Tick a box only when the work is built, verified and
> pushed to `main`. Update this file in the same commit as the work.
> What/why lives in [`SPEC.md`](SPEC.md); how to deploy in [`DEPLOYMENT.md`](DEPLOYMENT.md);
> how to develop in [`DEVELOPMENT.md`](DEVELOPMENT.md).
>
> Last updated: **2026-12-01**

Legend: `[x]` done & verified · `[ ]` not done · 👤 = needs the owner (cannot be done by an agent)

---

## Where we are right now

| | |
|---|---|
| **Current phase** | Phase 2 — Admin panel (2.1 login ✅, 2.2 categories ✅) |
| **Next up** | Step **2.3 Products** (owner: add GitHub deploy keys to switch on auto-deploy) |
| **Website shows** | A **demo catalogue** (`src/lib/catalog/demo-data.ts`) — real Supabase data arrives in step 2.4 |
| **Live database** | Supabase `storefront-prod` (Mumbai) — schema applied, **owner account created**, catalogue empty |
| **Deployed** | **Cloudflare (production): https://storefront.avesh-blog.workers.dev** (noindex) · Vercel (temporary review, owner-managed) |

### Waiting on the owner 👤
- [ ] 👤 Add GitHub deploy configuration (2 secrets + 2 variables, see `DEPLOYMENT.md` §4) → switches on auto-deploy
- [ ] 👤 Close the 7 old Dependabot PRs on GitHub (#1–#7) — agent's `gh` login is read-only
- [ ] 👤 GitHub → Settings → Advanced Security: enable **Dependabot alerts**, keep **security updates OFF** (no PRs)
- [ ] 👤 Confirm Vercel review deployment has the env vars listed in `DEPLOYMENT.md` §3
- [ ] 👤 Choose final brand name + buy domain (working name: **Saar**) — before launch
- [ ] 👤 Provide real products with photos (5–10 to start) — any time; needed by step 2.3/2.4
- [ ] 👤 Business WhatsApp number — needed in Phase 3

---

## Phase 0 — Foundation ✅ (except the Cloudflare deploy, tracked under Ops)

- [x] Next.js **16.4** + TypeScript (strict) + Tailwind CSS v4 project
- [x] OpenNext Cloudflare adapter configured; app verified in the local Cloudflare runtime (`npm run preview`)
- [x] Supabase project **storefront-prod** in **Mumbai (`ap-south-1`)**; CLI linked (ref `latsolomvhxxcypazncm`)
- [x] Public vs server-only env modules (`src/lib/env.public.ts`, `src/lib/env.server.ts` with `server-only`)
- [x] Build-time scan of browser files for secrets (`scripts/check-client-bundle.mjs`, runs in `cf:build` + CI)
- [x] gitleaks config + pre-commit hook (`.githooks/`) + full-history scan in CI
- [x] GitHub Actions CI: secret scan, lint, typecheck, Cloudflare build + bundle scan, `npm audit`
- [x] Security headers: storefront CSP, nonce-based CSP for `/admin` (`src/proxy.ts`), HSTS, frame blocking, etc.
- [x] Whole site `noindex` until launch (`NEXT_PUBLIC_SITE_INDEXABLE=false`)
- [x] GitHub repo `avesh-h/ecomm-site` (push via SSH alias `github-personal`; direct to `main`, no PRs)
- [x] Database schema migration (catalog, people & inquiries, staff/roles, audit, analytics, storefront views, storage bucket)
- [x] Explicit `service_role` table grants (hosted project has auto-grants off) — migration `20261130110650`
- [x] pgTAP security tests — **35 passing** (`supabase/tests/database/security.test.sql`)
- [x] Public sign-ups disabled in Supabase Auth (verified via `/auth/v1/settings`)
- [ ] Rotate the Supabase secret key **before launch** (current key was shared in chat during setup)

## Phase 1 — Design system & storefront ✅

- [x] Design tokens: warm paper neutrals, ink text, umber accent; light + dark mode (no flash)
- [x] Fonts self-hosted via `next/font`: Cormorant Garamond (display) + Hanken Grotesk (body)
- [x] Motion: slow scroll-reveal (`data-reveal` + one observer), hover zoom, image cross-fade; respects reduced motion
- [x] Header (desktop nav + no-JS mobile menu), footer, theme toggle, skip link
- [x] Home page (hero, categories, "Currently loved", edit spotlight, brand note)
- [x] Category pages, unlimited depth (`/c/[...path]`), breadcrumbs, sub-category photo tiles
- [x] Product page (`/p/[slug]`): gallery (swipe on mobile), generic variant picker, price modes, availability, details
- [x] Collection pages (`/edits/[slug]`), styled 404
- [x] Catalog data layer behind one interface (`src/lib/catalog/`) — demo source now, Supabase in 2.4
- [x] Demo photos (15 Unsplash images, credits in `docs/demo-image-credits.md`), 4:5 WebP at 600/1200 px
- [x] Zero-cost image pipeline: `next/image` + custom loader (`src/lib/images/loader.ts`)
- [x] Mobile verified (iPhone viewport): no overflow, 44px tap targets, 2-column grids
- [x] Owner approved the look & feel (2026-11-30)
- [ ] Sticky "Inquire on WhatsApp" bar on mobile product pages → Phase 3
- [ ] Search UI → Phase 5 · About/Contact/Privacy/Terms → Phase 5

## Phase 2 — Admin panel (catalogue management) ⏳

### 2.1 Login, roles, admin shell ✅
- [x] `/admin/login` — email + password, active staff only, generic error, Supabase rate limits
- [x] Data access layer `requireStaff(capability)` (`src/lib/auth/staff.ts`) used by every admin page & action
- [x] Roles & capabilities map (`src/lib/auth/roles.ts`): owner, admin, catalog_manager, sales_agent, viewer
- [x] Role-aware sidebar (desktop) + menu (mobile); "no access" page
- [x] Forced password change for temporary passwords; password rule: **min 8 characters**
- [x] Dashboard with RLS-scoped counts
- [x] `npm run admin:create-owner` (one-time, terminal-only, hidden password input)
- [x] Owner account created on storefront-prod 👤
- [x] Verified: 21 end-to-end browser checks against local Supabase; strict nonce CSP, `no-store`, `noindex` in workerd

### 2.2 Categories ✅ (2026-12-01)
- [x] Category tree view (all levels) with status badges, thumbnails, product counts — `/admin/categories`
- [x] Create / edit: name, auto web address (slug) with full-link preview, parent, description, SEO title/description with counters
- [x] Cover photo upload: browser crops to 4:5 + resizes to WebP 600/1200 → server action checks real WebP bytes → Supabase Storage `product-images/categories/…`; replaced/removed photos are deleted
- [x] Active / hidden toggle (hides the category and its whole subtree from the storefront views)
- [x] Move up/down among siblings; move under another parent (path cascades + automatic 301 redirect)
- [x] Safe delete (blocked while it has products or sub-categories)
- [x] Audit log entries verified (create/update/delete)
- [x] Verified: 23 browser checks on the dev server **and** inside the Cloudflare runtime (local Supabase); phone layout checked
- Note: photo upload needs a browser that can create WebP (Chrome, Edge, Firefox). Older Safari shows a clear message.

### 2.3 Products ⏳
- [ ] Product list: search, filter by status/category, quick status toggle
- [ ] Create / edit: name, slug, descriptions, brand, primary + extra categories
- [ ] Price & visibility: price, compare-at, mode `show` / `on_request` / `hidden`
- [ ] Availability; optional stock tracking
- [ ] Optional variants (any option axes) with optional per-variant price/stock
- [ ] Category attributes (values per product)
- [ ] Photo upload (multi, reorder, required alt text, per-variant images)
- [ ] 🔒 Sourcing panel (Amazon / local shop / wholesaler…, link, contact, cost price, notes) — catalog roles only
- [ ] Status: draft / active / inactive / archived; featured flag; scheduled publish
- [ ] SEO fields with live Google preview

### 2.4 Website switches to real data ⏳
- [ ] Supabase catalog source reading `storefront_*` views (replaces demo source)
- [ ] ISR + on-demand revalidation when the admin saves (`revalidateTag`/`revalidatePath`)
- [ ] OpenNext incremental cache binding (Workers KV) so revalidation works on Cloudflare
- [ ] Remove/park demo data; image loader serves Supabase Storage files
- [ ] Redirects table applied to storefront requests (`storefront_redirects`)

### 2.5 Remaining admin ⏳
- [ ] Collections ("Edits") management
- [ ] Attributes management (Size, Colour, Fabric…, per category)
- [ ] Staff management (owner): add staff with temporary password, change role, deactivate, reset password
- [ ] Activity log viewer (owner/admin)
- [ ] Redirects manager, site settings (WhatsApp number, brand texts)

## Phase 3 — Inquiries (WhatsApp) ⏳
- [ ] Inquiry bottom sheet: optional name, optional phone (E.164), optional message
- [ ] Cloudflare Turnstile + per-visitor/IP rate limit + Zod validation (server action, secret key insert)
- [ ] Inquiry saved with `INQ-XXXXX` ref → opens `wa.me/<business number>` with prefilled text
- [ ] Contacts matched by phone; visitor journey attached
- [ ] Admin inbox: list, filters, status flow (new → contacted → negotiating → converted/lost/spam), assignee, notes
- [ ] Sticky mobile inquire bar on product pages

## Phase 4 — Analytics ⏳
- [ ] Anonymous visitor cookie + batched events to `/api/e` (`sendBeacon`), bot filtering, rate limit
- [ ] Events: page/category/product views, impressions, clicks, variant select, search, filters, inquiry, WhatsApp, scroll, engaged time
- [ ] Daily rollups (`daily_metrics`) via pg_cron; raw events retained 90 days
- [ ] Admin dashboards: top categories/products, sources/UTM, search terms (incl. zero results), funnel, device & city
- [ ] Consent bar + Microsoft Clarity (storefront only, inputs masked)

## Phase 5 — SEO & launch ⏳
- [ ] JSON-LD: Product/Offer, BreadcrumbList, ItemList, Organization, WebSite + SearchAction
- [ ] `sitemap.xml` (split by type), OG images, manifest
- [ ] Search page + Postgres full-text + `pg_trgm` + Hinglish synonyms
- [ ] About, Contact, Privacy (DPDP-aware), Terms
- [ ] Lighthouse ≥ 95 mobile, Core Web Vitals passing, rich-results test passing
- [ ] Domain connected to Cloudflare; `NEXT_PUBLIC_SITE_INDEXABLE=true`; Google Search Console + Bing Webmaster
- [ ] Secret key rotated (see Phase 0)

## Phase 6 — Later ⏳
- [ ] Customer signup via WhatsApp "reverse verification" (free); wishlist & saved items
- [ ] Resend as Supabase SMTP (self-service password reset) — after domain
- [ ] Optional MFA for staff

---

## Ops & infrastructure

### Deployment
- [x] Vercel review deployment (temporary; free plan is non-commercial) 👤
- [x] Cloudflare account created 👤
- [x] `wrangler login` 👤
- [x] Workers KV namespace `NEXT_INC_CACHE_KV` + binding; regional cache + cache interception enabled (`open-next.config.ts`)
- [x] `SUPABASE_SECRET_KEY` stored as encrypted Worker secret (`wrangler secret put`)
- [x] First deploy to **https://storefront.avesh-blog.workers.dev** (noindex) + smoke test (pages, photos, 404, headers, robots, admin redirect, nonce CSP, canonical URLs) — 2026-12-01
- [x] `npm run deploy` always builds with the production public URL
- [x] CI deploy job added (runs only after all checks pass; dormant until GitHub config is added)
- [ ] CI deploy job switched on — 👤 add `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` secrets + 2 variables
- [ ] Owner login verified on the Cloudflare deployment 👤
- [ ] Custom domain on Cloudflare (Phase 5)

### Reliability
- [ ] Nightly database backup (`pg_dump`) via GitHub Actions to a private location (Supabase Free has no backups)
- [ ] Daily keep-alive so the free Supabase project never pauses
- [x] Dependabot update PRs disabled (updates applied directly on `main`); `npm audit` in CI

---

## Change log (major milestones)
| Date | Milestone |
|---|---|
| 2026-11-26 | Spec approved; Phase 0 foundation; Supabase Mumbai project; initial schema + 32 security tests |
| 2026-11-30 | Phase 1 storefront + design system; demo photos; moved to `main` in `~/aws-learning/ecomm`; GitHub repo; Phase 2.1 admin login & roles; service_role grant fix; owner account created |
| 2026-12-01 | Step 2.2 categories admin (tree, photos, hide/show, reorder/move, safe delete) |
| 2026-12-01 | Documentation overhaul (this roadmap, deployment & development guides, agent entry point); first Cloudflare deploy + gated CI deploy job |
