# Roadmap & Progress

> **Single source of truth for progress.** Tick a box only when the work is built, verified and
> pushed to `main`. Update this file in the same commit as the work.
> What/why lives in [`SPEC.md`](SPEC.md); how to deploy in [`DEPLOYMENT.md`](DEPLOYMENT.md);
> how to develop in [`DEVELOPMENT.md`](DEVELOPMENT.md).
>
> Last updated: **2026-12-09**

Legend: `[x]` done & verified · `[ ]` not done · 👤 = needs the owner (cannot be done by an agent)

---

## Where we are right now

| | |
|---|---|
| **Current phase** | Phase 3 — Inquiries ✅ (A routing, B inquiry sheet, C Admin → Inquiries, D Place order vs Ask a question) · Phase 2.5 Staff management ✅ · Validation & error-handling check ✅ · Installable app (PWA, 2.7) ✅ · Source price + margin (D37) ✅ · Category pages of 24 (D38) ✅ · Admin → Content: header menu + footer editable (D39) ✅ · Delete orders & inquiries (D40) ✅ · Separate "Saar Admin" app (D41) ✅ · Category margins (D42) ✅ |
| **Next up** | Phase 4 analytics (recommended; also unlocks a "Most visited" product section), or the rest of 2.5 (collections, attributes, activity log), or Turnstile (needs keys 👤) |
| **Website shows** | **Real data from Supabase** (the former demo catalogue was imported into the database on 2026-12-02 and is edited in the admin) |
| **Live database** | Supabase `storefront-prod` (Mumbai) — schema applied, owner account, **12 demo categories/13 products** (incl. owner's test items) |
| **Deployed** | **Cloudflare (production): https://shop.saar-store.workers.dev** (visible to Google from the next deploy, D33) · Vercel (temporary review, owner-managed) |

### Waiting on the owner 👤
- [ ] 👤 Turn on "Keep Supabase awake": commit `.github/workflows/keep-alive.yml`, add GitHub variables `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Settings → Secrets and variables → Actions → Variables), then Actions → "Keep Supabase awake" → **Run workflow** once to test
- [ ] 👤 Run `npm run cf:kv-cleanup` on **18 Dec** and **19 Dec 2026** to finish removing old cache copies (1,366 left after the first 900; free limit is 1,000 deletes a day)
- [ ] 👤 Change the password of the database used by the deleted `backend` worker (its `DATABASE_URL` was stored as plain text in Cloudflare)
- [ ] 👤 Add GitHub deploy configuration (2 secrets + 2 variables, see `DEPLOYMENT.md` §4) → switches on auto-deploy
- [ ] 👤 Close the 7 old Dependabot PRs on GitHub (#1–#7) — agent's `gh` login is read-only
- [ ] 👤 GitHub → Settings → Advanced Security: enable **Dependabot alerts**, keep **security updates OFF** (no PRs)
- [ ] 👤 Confirm Vercel review deployment has the env vars listed in `DEPLOYMENT.md` §3
- [ ] 👤 Choose final brand name + buy domain (working name: **Saar**) — before launch
- [x] 👤 Logo chosen (2026-12-03): **twin bangles**, gold on emerald. Favicon, iPhone/Android icons and header mark added (D32)
- [ ] 👤 Provide real products with photos (5–10 to start) — any time; needed by step 2.3/2.4
- [x] 👤 Business WhatsApp number — +91 79842 86922 (site default, Admin → Settings)
- [ ] 👤 Cloudflare Turnstile widget (free): dashboard → Turnstile → Add widget → send the site key + secret key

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
- [x] Whole site `noindex` until launch (`NEXT_PUBLIC_SITE_INDEXABLE=false`) — **changed 2026-12-04 (D33): production is indexable on workers.dev; local/previews stay noindex**
- [x] GitHub repo `avesh-h/ecomm-site` (push via SSH alias `github-personal`; direct to `main`, no PRs)
- [x] Database schema migration (catalog, people & inquiries, staff/roles, audit, analytics, storefront views, storage bucket)
- [x] Explicit `service_role` table grants (hosted project has auto-grants off) — migration `20261130110650`
- [x] pgTAP security tests — **35 passing**, also on the hosted database (`supabase/tests/database/security.test.sql`)
- [x] Public sign-ups disabled in Supabase Auth (verified via `/auth/v1/settings`)
- [ ] Rotate the Supabase secret key **before launch** (current key was shared in chat during setup)

## Phase 1 — Design system & storefront ✅

- [x] Design tokens: warm paper neutrals, ink text, umber accent; light + dark mode (no flash)
- [x] Fonts self-hosted via `next/font`: Cormorant Garamond (display) + Hanken Grotesk (body)
- [x] Motion: slow scroll-reveal (`data-reveal` + one observer), hover zoom, image cross-fade; respects reduced motion
- [x] Header (desktop nav + no-JS mobile menu), footer, theme toggle, skip link
- [x] Mobile menus (store + admin) close by themselves: on choosing a link, tapping outside (dimmed backdrop), Back, or Escape (`src/components/auto-close-menu.tsx`, 2026-12-05)
- [x] Home page (hero, categories, "Currently loved", edit spotlight, brand note)
- [x] Category pages, unlimited depth (`/c/[...path]`), breadcrumbs, sub-category photo tiles
- [x] Product page (`/p/[slug]`): gallery (swipe on mobile), generic variant picker, price modes, availability, details
- [x] Product page **Share** row: WhatsApp (wa.me), Instagram (phone share sheet; on computers copies the link + opens Instagram messages), Copy link (`share-buttons.tsx`, 2026-12-05)
- [x] Collection pages (`/edits/[slug]`), styled 404
- [x] Catalog data layer behind one interface (`src/lib/catalog/`) — Supabase source since 2.4
- [x] Demo photos (15 Unsplash images, credits in `docs/demo-image-credits.md`), 4:5 WebP at 600/1200 px — now stored in Supabase Storage (2.4)
- [x] Zero-cost image pipeline: `next/image` + custom loader (`src/lib/images/loader.ts`)
- [x] Mobile verified (iPhone viewport): no overflow, 44px tap targets, 2-column grids
- [x] Owner approved the look & feel (2026-11-30)
- [ ] Sticky inquiry bar on mobile product pages → Phase 3
- [ ] Search UI → Phase 5 · About/Contact/Privacy/Terms → Phase 5

## Phase 2 — Admin panel (catalogue management) ⏳

### 2.1 Login, roles, admin shell ✅
- [x] `/admin/login` — email + password, active staff only, generic error, Supabase rate limits
- [x] Data access layer `requireStaff(capability)` (`src/lib/auth/staff.ts`) used by every admin page & action
- [x] Roles & capabilities map (`src/lib/auth/roles.ts`): owner, admin, catalog_manager, sales_agent, viewer
- [x] Role-aware sidebar (desktop) + menu (mobile); "no access" page
- [x] Forced password change for temporary passwords; password rule: **min 8 characters**
- [x] Show/hide (eye) button on every password field: login + change password (`src/components/admin/password-field.tsx`, 2026-12-05)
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

### 2.3 Products ✅ (built in 3 parts: A basics ✅ · B sourcing ✅ · C extras ✅)
- [x] Product list: search by name, filter by status / category (includes sub-categories), quick Hide / Go live, pages of 30
- [x] Create / edit: name, slug (old links auto-redirect), short + full description, brand, main + extra categories
- [x] Price & visibility: price, compare-at ("was"), mode `show` / `on_request` / `hidden` (entered in ₹, stored in paise)
- [x] Availability (in stock / unavailable / made to order / coming soon)
- [x] Photo upload: up to 10, reorder (first = cover), required description (alt text), remove; files cleaned up
- [x] Status: draft / live / hidden / archived (going live needs a photo); featured flag; delete (removes photos)
- [x] 🔒 **Part B** — Sourcing panel on the product page (2026-12-02): any number of sources per product (Amazon / Flipkart / local shop / wholesaler / manufacturer / other), name, link (auto `https://`), phone (Indian numbers → `+91…`, Call + WhatsApp links), cost price with **margin** (red if loss), notes. Owner/admin/catalog manager only; never in any storefront view; 4 browser tests
- [x] **Part C** — Optional stock tracking ("Track how many I have"): product-level count, or per variant (product total = sum of variants on sale); 0 → "Currently unavailable" automatically; list shows "N in stock" / "Out of stock"
- [x] **Part C** — Optional variants: up to 3 options × 20 values (≤ 100 combinations), each with own price (empty = product price), availability, stock and a **Sell** switch; option order preserved (`src/lib/catalog/variant-axes.ts`)
- [x] **Part C** — SEO title/description with a **live Google preview** (products + categories); the website uses them for `<title>` / meta description
- [x] **Part C** — Scheduled publish: "Go live on" (India time); list shows "Live 15 Jan…"; website hides it until then
- [ ] Per-variant photos (e.g. a photo per colour) — later
- [ ] Category attributes (values per product) — after Attributes management (2.5)

### 2.4 Website switches to real data ✅ (except redirects + instant refresh)
- [x] Supabase catalog source reading `storefront_*` views only (`src/lib/catalog/supabase-source.ts`, cookie-less publishable-key client)
- [x] Demo catalogue imported into the database (11 categories, 12 products, 27 photos, variants, 14 attributes, 2 collections); `demo-data.ts` and `public/demo/` deleted
- [x] ISR: storefront pages cached, rebuilt in the background at most once a minute (`revalidate = 60`); new products/categories render on first visit
- [x] OpenNext: KV incremental cache + **memory queue** (background rebuilds on Cloudflare, verified in `npm run preview`)
- [x] Admin saves call `revalidateStorefront()` (instant locally / on `next start`)
- [x] Image loader serves Supabase Storage files; home page uses featured products (falls back to newest) and the first collection
- [ ] Instant refresh on Cloudflare after an admin save — needs a D1 tag cache (free) in `open-next.config.ts` + `wrangler.jsonc`
- [ ] Redirects table applied to storefront requests (`storefront_redirects`)

### 2.4b Photo quality & speed ✅ (2026-12-02)
- [x] One shape for every photo: 4:5, saved at 600 px and 1200 px WebP
- [x] Size budget per file (600 px ≤ 120 KB, 1200 px ≤ 300 KB): quality lowered automatically to fit — checked again on the server
- [x] Photos under 1000 px (across the visible part) are refused as "too small / blurry"
- [x] Per-photo framing switch: **Fill** (crop) or **Whole** (whole product on a soft background from the photo's edges); very wide photos switch to Whole automatically
- [x] Each photo's main colour saved (`product_images.tone`, `categories.image_tone`) and shown while it loads; existing photos backfilled
- [x] Storage bucket accepts only WebP ≤ 300 KB (migration `20261202074851`)
- [x] Product gallery on phones: 3 photos load on open, the rest one swipe ahead
- [x] pgTAP security tests run on the hosted database (`npx supabase test db --remote`) — 35 passing
- [ ] Later (launch): serve photos through the custom domain / Cloudflare cache to save Supabase egress

### 2.5 Remaining admin ⏳
- [x] **Home page manager (2026-12-09, SPEC D35)** — Admin → **Home page**: sections Hero (always first) · Categories · Products · Spotlight · Quote; add / edit / delete, show-hide, drag-and-drop or ↑ ↓ ordering; Products sections hand-picked (search + order) or automatic (Featured / Newest / From a category); photos = own upload or a product's photo; today's home content copied in as the starting sections (site looked identical); replaced the "Collections – Soon" menu item
  - [x] Database: `home_sections`, `home_section_items`, public views, one-hero rule, hero can't be deleted, all-or-nothing save/reorder functions, audit — migrations `20261209100000`, `20261209100100`; 71 pgTAP tests
  - [x] Browser tests `home-sections.spec.ts` (add, pick products, arrows + drag, hide/show, edit, bad link refused, own photo upload + cleanup, delete, viewer blocked)
  - [ ] Later: "Most visited" automatic source (needs Phase 4 analytics)
- [x] **Admin → Content (2026-12-15, SPEC D39)** — "Home page" in the admin menu became **Content**: one hub for **Home page**, **Header menu** and **Footer**
  - [x] Header menu + both footer columns: add category / collection / custom link, own words, ↑ ↓, hide/show, edit, delete; warning when a link's category is hidden
  - [x] Footer words editable (big line, short text, column headings, small print, bottom right)
  - [x] Database: `menu_items`, `site_content`, public views, link-address check, limits, audit — migration `20261215100000`; 11 more pgTAP tests (96 total)
  - [x] Browser tests `content.spec.ts`; old `/admin/home` address redirects
- [ ] Collections ("Edits") management
- [ ] Attributes management (Size, Colour, Fabric…, per category)
- [x] **Staff management (2026-12-03, owner only):** add staff (name, email, optional mobile, role, temporary password, typed or generated and shown once), first sign-in forces their own password, change name/role, **turn access off/on** (signed out everywhere and blocked at sign-in; history kept, no deleting), reset password; role guide on the page; the owner's own account isn't editable there
- [ ] Activity log viewer (owner/admin)
- [ ] Redirects manager, site settings (WhatsApp number ✅, footer texts ✅ via Content)

### 2.6 Mobile experience ✅ (owner's top priority — most visitors are on phones; built 2026-12-02)
Audit of the live site on 2026-12-02 (320/360/390/430 px, slow 4G + mid-range phone CPU):
fits every width, no layout shift (CLS 0), server 0.3 s, first text ~1 s — but main photo 3.6–3.9 s (category 6 s),
small tap targets and some 10–11 px text.
Result (same tests, production build): main photo on **typical 4G ≈ 0.9–1.0 s** (live was 1.3–3.4 s); on harsh slow 4G 2.0–3.2 s (was 3.2–6.0 s); fonts 59–93 KB (was 130–164 KB); CLS 0.
- [x] Sticky bottom bar on product pages (price + chosen variant + Inquire), appears when the main button scrolls away; rendered in `<body>` via a portal; safe-area aware
- [x] Speed: variable display font + single body weight + italic not preloaded; ₹ drawn in the body font (saves a 33 KB font file); early connection to Supabase Storage; first photos `loading="eager"` + `fetchPriority="high"` (Next 16 deprecates `priority`); hover-only second photos no longer downloaded on phones; photo viewer code loads on tap; new **900 px** photo size (`npm run images:backfill`)
- [x] Tap targets ≥ 44 px everywhere (menu, logo, theme toggle, breadcrumbs, footer, Description/Details rows); text ≥ 12 px
- [x] Home on phones: categories in a 2-column grid, tighter section spacing (~30% shorter page)
- [x] Header: search icon (new `/search` page, noindex) + WhatsApp shortcut (shown once `site.whatsapp` is set in Phase 3); theme toggle moved into the phone menu
- [x] Gallery: position dots; full-screen viewer (swipe, tap-to-zoom at the tapped point, drag, Esc/✕)
- [x] Safe areas (`viewport-fit=cover`); quicker fades on phones; content shows after 2.5 s even if scripts are slow
- [x] Footer collections now come from the database (were hard-coded)
- [x] Mobile tests (`tests/e2e/mobile.spec.ts`): 320/390 px no-overflow, tap ≥ 44 px, text ≥ 12 px, sticky bar, viewer, search, font budget
- [ ] Later: real-device check on a low-end Android + iPhone; photo per variant colour

### 2.7 Installable app (PWA) ✅ (2026-12-14, D36)
- [x] Manifest: `id`, `scope`, standalone, maskable icon, Search shortcut; iPhone "Add to Home Screen" tags (`appleWebApp`)
- [x] Service worker `public/sw.js` (plain JS): pages network-first (as fresh as the website), build files + photos cache-first, `/admin`, `/api`, forms and `?query` pages never touched; old versions cleaned up on update
- [x] Offline: saved pages still open with a "You're offline … prices may have changed" line; unseen pages show `/offline` (noindex) with "Saved on this device" links; the home page is saved at install so the app always opens
- [x] `/sw.js` served `no-store` + its own CSP (`public/_headers`); registered only in production builds
- [x] Tests `tests/e2e/pwa.spec.ts` (manifest/iPhone tags/noindex everywhere; offline behaviour against `npm run preview`)
- [ ] 👤 Try it on your phone after deploy: Chrome → ⋮ → **Install app** (Android) · Safari → Share → **Add to Home Screen** (iPhone)
- [ ] Later (optional): push notifications ("new winter collection"), custom "Install" button
- [x] **Separate admin app "Saar Admin" (2026-12-17, SPEC D41)** — own manifest `/admin.webmanifest` (scope `/admin`), dark-background icon, **Install app** in the admin menu (install prompt on Android/Chrome, steps on iPhone), no offline copies of admin pages; test in `pwa.spec.ts`
- [ ] 👤 After deploy: on your phone open `/admin`, sign in, Menu → **Install app**

## Phase 3 — Inquiries (saved in admin + WhatsApp) ⏳
Owner's decisions 2026-12-02 (SPEC D28): every inquiry is saved; visitor then chooses WhatsApp or a call back.
- [x] **Part B (2026-12-02)** — Inquiry sheet on the product page (both Inquire buttons; bottom sheet on phones): product + chosen variant pre-filled, mobile number, optional name, optional message
  - [x] **"Continue on WhatsApp"** → saves the inquiry (`INQ-XXXXX`), then opens `wa.me/<routed number>` with product + variant + reference + link (phones jump straight in; desktop shows an "Open WhatsApp" button)
  - [x] **"Request a call back"** → saves the inquiry only (mobile **required**, also enforced in the database)
  - [x] Saved: channel, routed number, product name + variant copies, contact (one per phone), source page; migration `20261202130618`
- [x] **Part A (2026-12-02)** — WhatsApp number routing: **product number → its category → parent categories → site default** (`src/lib/inquiry-routing.ts`); typed numbers; product may override; category/product forms show where inquiries go when empty
- [x] Database: `inquiry_whatsapp` on `categories` + `products` (E.164 check), site default `inquiry.whatsapp_default` = +91 79842 86922 in `site_settings`, public `storefront_settings` view (whitelisted keys only) — migration `20261202122438`; 38 pgTAP tests
- [x] **Admin → Settings** (owner/admin): default WhatsApp number
- [x] Part B: routed number + choice (WhatsApp / call back) saved on each inquiry
- [x] Spam protection: hidden trap field, "too fast" check (1.5 s), rate limits (5 per visitor network / 10 min, 3 per phone / hour — salted hash, no raw IP stored), Zod validation; server action + secret-key insert in one narrow module (`src/lib/inquiries/create.ts`)
- [ ] Cloudflare Turnstile ("are you human" check) — needs a free Turnstile widget 👤 (site key + secret key), then a small follow-up
- [x] Contacts matched by phone (one contact per number; repeat customers recognised)
- [ ] Visitor journey attached (Phase 4 analytics)
- [x] **Part C (2026-12-03) — Admin → Inquiries** (owner/admin/sales agent): list with status tabs + counts, search (ref, name, mobile, product), WhatsApp/call back and date filters; detail page with **Call** / **WhatsApp** buttons (reply pre-filled with the reference), product + variant + message, links to the product, "earlier from this number"; dashboard "New inquiries" tile links to the list
  - [x] Fixed statuses: New → Contacted → Negotiating → Completed / Lost / Spam (with history: who changed it, when — recorded by the database)
  - [x] **Notes timeline** per inquiry (who/when; notes can't be edited or deleted) — table `inquiry_notes` + `staff_directory` view (names only), migration `20261203073406`; 47 pgTAP tests
- [x] Sticky mobile inquire bar on product pages (built in 2.6)
- [x] Header WhatsApp shortcut uses the site default number
- [x] **Part D (2026-12-07) — Place order vs Ask a question** (SPEC D34): two buttons on the product page (and the phone sticky bar); sold out → only "Ask when it's back"
  - [x] Same sheet; "Place order" adds a quantity picker (1–99) + "No payment now" note; WhatsApp message says "I'd like to order … × qty" vs "I have a question about …"; server refuses orders for sold-out items
  - [x] Admin → **Orders & inquiries** (one page): All / Orders / Inquiries tabs, Order/Inquiry label + quantity on each row, status chips per type; dashboard tiles "New orders" + "New inquiries"
  - [x] Separate status steps — order: New → Confirmed → Shipped → Delivered / Cancelled / Spam; enforced in the database
  - [x] **Switch to order** button (one way, status → Confirmed, shown in history) — migrations `20261207100000` + `20261207100100`; 58 pgTAP tests
- [x] **Delete orders & inquiries (2026-12-16, SPEC D40)** — owner/admin only: **Delete** button on an item's page, and tick boxes + "Select all on this page" + **Delete selected** on the list (asks to confirm first); notes and history go too; a contact whose last inquiry is deleted is removed as well
  - [x] Database: delete rule for owner/admin only, contact clean-up trigger — migration `20261216100000`; 6 more pgTAP tests (102 total)
  - [x] Browser test in `inquiries-admin.spec.ts` (delete one, cancel, delete several, contact gone)

## Phase 4 — Analytics ⏳
- [ ] Anonymous visitor cookie + batched events to `/api/e` (`sendBeacon`), bot filtering, rate limit
- [ ] Events: page/category/product views, impressions, clicks, variant select, search, filters, inquiry, WhatsApp, scroll, engaged time
- [ ] Daily rollups (`daily_metrics`) via pg_cron; raw events retained 90 days
- [ ] Admin dashboards: top categories/products, sources/UTM, search terms (incl. zero results), funnel, device & city
- [ ] Consent bar + Microsoft Clarity (storefront only, inputs masked)

## Phase 5 — SEO & launch ⏳
- [x] JSON-LD: Product/Offer (₹, availability, price ranges for variants), BreadcrumbList, ItemList, Organization, WebSite + SearchAction (2026-12-04)
- [x] `sitemap.xml` (one file with photo entries; split by type only if it passes ~10,000 pages), share previews with product/category photos, manifest (2026-12-04)
- [x] 👤 Google Search Console on `shop.saar-store.workers.dev`: **verified 2026-12-04** (HTML-tag method; keep `site.googleSiteVerification` or verification is lost)
- [x] 👤 Submitted `sitemap.xml` in Search Console (2026-12-04; "Couldn't fetch" at first is normal — recheck in a few days)
- [ ] 👤 Hide or delete demo/test products and categories (they'd appear on Google)
- [x] 👤 GitHub variable `PROD_SITE_INDEXABLE` is not set, so deploys default to visible (checked 2026-12-04)
- [ ] Search page + Postgres full-text + `pg_trgm` + Hinglish synonyms
- [ ] About, Contact, Privacy (DPDP-aware), Terms
- [ ] Lighthouse ≥ 95 mobile, Core Web Vitals passing, rich-results test passing
- [ ] Domain connected to Cloudflare + move with 301 redirects and Search Console "Change of address" (DEPLOYMENT.md §7); Bing Webmaster
- [ ] Secret key rotated (see Phase 0)

### Source price + margin ✅ (2026-12-14, D37)
- [x] Private table `product_pricing` (source price, margin %); our price = the product's Price. Filled in for the 120 demo watches (20%)
- [x] Product form: **Source price** + **Margin %** work out the Price (₹10 rounding); typed price keeps the real margin; both empty = price typed by hand
- [x] Import script saves them; supplier panel margin now means "on top of the cost" (same as the form)
- [x] 10 database security tests (visitors, viewer, sales agent can't see or change them) + browser test

### Category margins ✅ (2026-12-17, D42)
- [x] Private table `category_pricing`; sub-categories inherit the parent's margin; no site default
- [x] Category page → **Margin 🔒**: type a margin → **Preview new prices** → **Apply** (all at once; refused if anything changed since the preview); "N products aren't at X% yet → Review and fix"
- [x] Categories list shows each margin ("margin 20% from Fashion")
- [x] Product form: **Use the category margin** (on by default; price worked out and locked) or own margin; moving category re-prices on save
- [x] Never touched: own margins, typed prices, variant prices; "was" price removed if no longer higher
- [x] 22 database tests + browser test `category-margins.spec.ts`

### Category pages in pages of 24 ✅ (2026-12-14, D38)
- [x] 24 pieces per page, newest first; ← Previous · 1 2 3 … · Next → (phones: "Page 2 of 9"); page 2+ at `/c/<path>/page/<n>`
- [x] The database sends only one page (`storefront_category_page`), not the whole catalogue
- [x] SEO: own title ("— Page 2") + canonical per page, page numbers in the sitemap, `/page/1` → category, past the end → 404
- [x] "page" reserved as a category web address (admin message + database check); 3 database tests + browser test
- [ ] Later: product, search and related-product pages still load the whole catalogue in the server (fine for hundreds of products; revisit at a few thousand)

### Bulk product import ⏳ (trial 2026-12-14)
- [x] Demo: ~120 products copied from a friend's CartPe store (`scripts/scrape-watchhouse.mjs`, `npm run import:products`) into the **hidden** category "Demo Watches" to show the scrape → import flow. Not for sale and never shown (that catalogue is branded replicas); remove with `npm run import:products -- --remove`
- [ ] Admin → Products → Import: CSV/Excel + photos (max 2 per product), preview with problems per row, import as Drafts, update by SKU

## Phase 6 — Later ⏳
- [ ] Customer signup via WhatsApp "reverse verification" (free); wishlist & saved items
- [ ] Resend as Supabase SMTP (self-service password reset) — after domain
- [ ] Optional MFA for staff

---

## Ops & infrastructure

### Testing
- [x] Browser tests in the codebase (Playwright, `tests/e2e/`, `npm run test:e2e`): 59 tests (incl. mobile, inquiry routing, inquiry sheet) — roles, products admin, photo rules, sourcing, variants/stock/SEO/scheduling, storefront, data safety; cleanup verified with retries (`npm run test:e2e:cleanup` by hand); uses your running `npm run dev` or starts one on :3100
- [x] pgTAP database security tests (51), runnable on the hosted database
- [ ] Run the browser tests in GitHub CI (needs Supabase test keys as GitHub secrets; ideally a separate test project after launch)

### Deployment
- [x] Vercel review deployment (temporary; free plan is non-commercial) 👤
- [x] Cloudflare account created 👤
- [x] `wrangler login` 👤
- [x] Workers KV namespace `NEXT_INC_CACHE_KV` + binding; regional cache + cache interception enabled (`open-next.config.ts`)
- [x] `SUPABASE_SECRET_KEY` stored as encrypted Worker secret (`wrangler secret put`)
- [x] First deploy to **https://shop.saar-store.workers.dev** (noindex) + smoke test (pages, photos, 404, headers, robots, admin redirect, nonce CSP, canonical URLs) — 2026-12-01
- [x] `npm run deploy` always builds with the production public URL
- [x] CI deploy job added (runs only after all checks pass; dormant until GitHub config is added)
- [ ] CI deploy job switched on — 👤 add `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` secrets + 2 variables
- [ ] Owner login verified on the Cloudflare deployment 👤
- [ ] Custom domain on Cloudflare (Phase 5)

### Validation, errors & spam (checkpoint 2026-12-03) ✅
- [x] Messages ("toasts") after admin actions; error pages for the website and admin (`error.tsx`, `global-error.tsx`); buttons lock while working
- [x] No silent failures: every save checks the database answer (inquiry status, category hide/show/move, source delete, staff access on/off with undo, password reset, password change)
- [x] Failed database reads show "couldn't load, try again" instead of a false empty/0/404 (dashboard, settings, product/inquiry/staff pages, category counts, inquiry saving)
- [x] Forms keep what was typed when saving fails (staff, settings, note, source, login, password); hidden-field errors are spelled out at the top
- [x] Validation matches the database (web address ≤ 120, clear "too long" messages, shown price > ₹0, variant limits, 23503/23514 errors explained)
- [x] Spam: limits re-checked inside the database under a lock + site-wide cap (migration `20261203120000`); invisible characters cleaned; stale/forged "opened at" refused; impossible URLs are a quick 404; offline inquiry shows a clear message and keeps the text
- [ ] 👤 Cloudflare rate-limit rule (free, dashboard → Security → WAF → Rate limiting): e.g. POST to `/p/*` and `/admin/login`, 10 per minute per IP → Block. Needs the owner's dashboard.
- [ ] Turnstile on the inquiry sheet **and** admin login (needs keys 👤)
- [ ] Later, only if spam appears: our own failed-login counter; stop audit-logging public inquiry inserts (saves database space); don't copy visitor names onto contacts

### Reliability
- [ ] **Later, only if needed: cut Cloudflare KV writes with a D1 tag cache.** Owner decided 2026-12-03 not to do it yet.
  - **Why:** the free plan allows 1,000 KV writes a day. Each deploy writes ~30–80, and every page visited is re-saved at most once a minute (`revalidate = 60`). On 2026-12-02 we used 568, which triggered a 50% warning email.
  - **Fix:** add a free Cloudflare D1 tag cache (`open-next.config.ts` + `wrangler.jsonc`). Admin saves then refresh pages instantly, so `revalidate` can go from 60 s to hours, which means far fewer writes.
  - **Do it when:** the 90% email arrives, or real traffic starts.
  - **If the limit is hit:** the site keeps working, but pages aren't cached until 00:00 UTC.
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
| 2026-12-02 | Step 2.3 part A products admin; step 2.4 website reads Supabase (demo catalogue imported into the database); 2.4b photo quality & speed rules; Playwright browser tests in the repo; CI audit fix (`ws`, `terser` overrides); 2.3 part B private sourcing panel; 2.3 part C variants, stock, SEO preview, scheduled publish; 2.6 mobile experience (speed, sticky bar, search, gallery viewer, tap/text sizes); Phase 3 Part A WhatsApp routing + Settings; Part B inquiry sheet (WhatsApp / call back, spam checks) |
| 2026-12-03 | Phase 3 Part C Admin → Inquiries (list, filters, detail, statuses with history, notes timeline); step 2.5 Staff management; validation & error-handling checkpoint (toasts, error pages, no silent failures, database spam guard); twin-bangles logo + favicon / app icons |
| 2026-12-04 | SEO: site visible to Google on workers.dev (D33), sitemap, structured data, share previews |
| 2026-12-05 | Password eye button; mobile menus close on tap / outside tap; product page Share row (WhatsApp, Instagram, Copy link) |
| 2026-12-09 | Home page manager: home page sections editable in the admin (D35) |
| 2026-12-15 | Admin → Content: editable header menu + footer (D39) |
| 2026-12-16 | Delete orders & inquiries, one or many at once (D40) |
| 2026-12-17 | Separate installable admin app "Saar Admin" (D41) |
| 2026-12-17 | Category margins with preview → apply (D42) |
| 2026-12-17 | "Keep Supabase awake" GitHub job (once a day) so the free project never pauses |
| 2026-12-17 | Cloudflare tidy-up: deleted unused workers `storefront` + `backend`; KV old-cache clean-up script, runs after every deploy |
| 2026-12-14 | Category pages in numbered pages of 24 (D38) |
| 2026-12-14 | Source price + margin on every product (D37); demo import of 120 watches into a hidden category |
| 2026-12-14 | Installable app (PWA): home-screen install, offline saved pages + offline page, prices always fresh online (D36) |
| 2026-12-07 | Phase 3 Part D: "Place order" + "Ask a question" buttons, orders and inquiries on one admin page with their own statuses, Switch to order (D34) |
| 2026-12-01 | Documentation overhaul (this roadmap, deployment & development guides, agent entry point); first Cloudflare deploy + gated CI deploy job |
