# Product Spec — Inquiry-first Catalog Platform (working name: **Saar**)

> Status: **APPROVED 2026-11-26** by the owner. This file is the **what & why**.
> Progress/checkboxes → [`ROADMAP.md`](ROADMAP.md) · Hosting/CI → [`DEPLOYMENT.md`](DEPLOYMENT.md) ·
> How to work on the code → [`DEVELOPMENT.md`](DEVELOPMENT.md).
> Last updated: 2026-12-01

---

## 1. What we're building and why

An **inquiry-only, sell-anything catalog website for India**, plus an **admin panel** that controls everything, plus **built-in analytics** that tell us what visitors actually like.

It is an **experiment**: launch a few categories (fashion, suit materials, home decor, gadgets), learn which categories/products attract attention, then double down.

**There is no cart, checkout or payment.** A visitor finds a product → taps **"Place order"** or **"Ask a question"** (D34) → we talk and close the sale on WhatsApp.

### Top priorities (in order, all non-negotiable)
1. **Security** — no secret ever reaches the browser, the repo, or logs.
2. **SEO** — every category and product is a fast, indexable, rich-result-ready page.
3. **Design** — Aesop-style premium minimalism with slow, soft, deliberate motion.

### Decisions log
| # | Decision | Choice |
|---|---|---|
| D1 | Business model | Inquiry-only via WhatsApp. No cart/checkout/payment. |
| D2 | Market | India only. Prices in ₹ (INR). English UI, Hinglish where it helps (taglines, search synonyms). |
| D3 | Design direction | Aesop-style: minimal, editorial, whitespace, few but large images, slow soft animation. Light + dark mode. |
| D4 | Phone on inquiry form | **Optional.** |
| D5 | Products in categories | A product can belong to **multiple** categories (one primary for URL/breadcrumb). |
| D6 | Admin login | Email + password (Supabase Auth). No MFA for now. Public signup disabled for staff. |
| D7 | End-user signup | **Later phase.** WhatsApp "reverse verification" (free). |
| D8 | Hosting | Cloudflare Workers (free) + OpenNext adapter. Supabase in Mumbai. |
| D9 | Budget | ₹0. Upgrade path: Cloudflare Workers Paid ($5/mo) if we outgrow free CPU limits. |
| D10 | UX analytics | Microsoft Clarity (free) + our own first-party event tracking. |
| D11 | Name & domain | Not decided yet. Must be decided **before public launch** (SEO builds on the domain). |
| D12 | Next.js caching model | `cacheComponents: false`. OpenNext warns Cache Components are "not fully supported on Cloudflare yet" (verified in our build, 2026-11-26). We use the stable model: static generation + ISR `revalidate` + `unstable_cache` tags + on-demand `revalidateTag`. Revisit when OpenNext support lands. |
| D13 | CSP strategy | Storefront is static/ISR, so it cannot use per-request nonces → strict CSP except `script-src 'unsafe-inline'` (no user HTML is rendered). `/admin` is always dynamic → strict **nonce + strict-dynamic** CSP from `src/proxy.ts` (matcher limited to `/admin` so cached pages never pay for it). Verified in the local workerd runtime. |
| D14 | Staff password rule | **Minimum 8 characters**, nothing else (owner's choice, 2026-11-30). Applies to `create-owner` and the admin password page. Supabase sign-in rate limits still apply. |
| D15 | Git workflow | Solo project: commit **directly to `main`** in `~/aws-learning/ecomm`, no branches or PRs. Push via SSH alias `github-personal` as `avesh-h`. |
| D16 | Dependency updates | Dependabot **update PRs disabled**; updates applied directly on `main` and tested. Security alerts (no PRs) are the signal. TypeScript 7 deferred (Next 16.4 targets TS 5). |
| D17 | Owner account creation | Terminal command `npm run admin:create-owner` (hidden password input) — the agent never sees the password. Further staff are created by the owner in the admin (step 2.5). |
| D18 | Temporary review hosting | Owner deployed to **Vercel** for quick visual review (2026-12-01). Not for launch: Vercel free is non-commercial. Production remains Cloudflare (D8). |
| D19 | Working brand name | **Saar** (सार, "essence"), set in `src/lib/site.ts`. Kept for now; final name + domain decided before launch (D11). |
| D21 | Test database | Until launch, **storefront-prod is also the test database** (owner's choice, 2026-12-01): agents test directly against it with clearly named test accounts/data (`test-…`) and **delete them afterwards**. No local Docker copy needed. **Before launch** a fresh Supabase project becomes production and this one stays as the test DB. |
| D20 | Demo content | The demo catalogue (15 free Unsplash photos, credits in `docs/demo-image-credits.md`) was **imported into the database on 2026-12-02** (owner's request) and the hard-coded files were deleted. It is ordinary data now: the owner edits or deletes it in the admin. |
| D23 | Photo rules | Every photo is 4:5 (600/1200 px WebP, ≤ 120/300 KB, made in the browser), at least ~1000 px of real detail, framed as **Fill** (crop) or **Whole** (fit on soft background). Its main colour is stored and shown while loading. The storage bucket accepts only WebP ≤ 300 KB. Owner approved 2026-12-02. |
| D24 | Automated tests | Browser tests (Playwright) live in `tests/e2e/` and run on the laptop with `npm run test:e2e` against the test database, creating only `TEST …` data that is deleted afterwards. They join GitHub CI later, once test keys are stored as GitHub secrets. Owner approved 2026-12-02. |
| D25 | Sourcing panel | Each product can have several sources (where it's bought), with optional link, phone (Indian numbers stored as `+91…`), cost price and notes; the admin shows the **margin** against the selling price. Visible only to owner, admin and catalog manager (capability `sourcing.view` + RLS); never part of the website. Built 2026-12-02. |
| D26 | Variants, stock & scheduling | Variants: ≤ 3 options, ≤ 100 combinations, each with optional own price, availability, stock and an on/off ("Sell") switch. Stock tracking is optional; when on, availability follows the count (0 → unavailable). "Go live on" uses India time. Per-variant photos deferred. Built 2026-12-02. |
| D27 | Mobile rules | Mobile-first is the top design rule: tap targets ≥ 44 px, text ≥ 12 px, no sideways scroll at 320 px; sticky Inquire bar on product pages; photos stored at 600/900/1200 px; fonts limited to ~60–90 KB per page; main photo should appear in ~1 s on typical 4G. Search is a simple server-side match over the public catalogue (fine for hundreds of products). Owner approved 2026-12-02. |
| D28 | Inquiry flow & routing | Every inquiry is saved in the admin. The sheet offers **Continue on WhatsApp** (free `wa.me` click-to-chat; mobile optional) or **Request a call back** (mobile required). WhatsApp number routing: product → category → parent categories → site default; numbers are typed (any business number), a product may override its category, and forms show the inherited number. Inquiries use fixed statuses (New, Contacted, Negotiating, Completed, Lost, Spam) plus a staff notes timeline. Numbers are visible to visitors in the WhatsApp link, so use business numbers. Spam: hidden trap field + minimum fill time + rate limits now; Turnstile when keys exist. Owner decided 2026-12-02. |
| D29 | Inquiry handling in the admin | Inquiries are handled in **Admin → Inquiries** by owner/admin/sales agent. Status changes and notes are made with the staff member's own login, so the database records **who** and **when**. Notes are a timeline: they can't be edited or deleted (correct with a new note). Other staff see only colleagues' **names** (`staff_directory` view), never emails or roles. Decided 2026-12-03 (as planned in D28). |
| D30 | Staff accounts | Only the **owner** adds and manages staff (Admin → Staff). There is no public sign-up. Staff sign in with **email + password**. No email is sent, so the address only has to be unique. The owner sets or generates a temporary password, which is shown **once**, and the person must choose their own on first sign-in. Roles: Admin, Catalog manager, Sales agent, Viewer (exactly one Owner). People are never deleted, only **access off** (signed out everywhere, sign-in blocked), so their notes and history stay. The owner's own account is managed under Password, not on the Staff page. Decided 2026-12-03. |
| D31 | Errors, messages & spam limits | **Messages:** short admin messages ("toasts") appear at the bottom after an action (success fades after ~6 s; problems stay until closed). Only fixed texts from `src/lib/toasts.ts` can be shown. Form problems appear next to the field, with a summary at the top of long forms. Forms **keep what was typed** when saving fails. **Failures are never silent:** every save checks the database answer. If the database can't be read, a calm "couldn't load this, try again" page appears instead of a false "empty" or "not found". Buttons lock while working (no double-clicks). **Spam:** the database itself re-checks the inquiry limits under a lock (5 per network per 10 min, 3 per mobile per hour, **100 site-wide per 10 min**), so bursts can't slip through. Invisible/control characters are removed from visitors' names and messages. Impossible web addresses are a quick 404. Turnstile and a Cloudflare rate-limit rule remain the next layers (need the owner's dashboard). Decided 2026-12-03. |
| D32 | Logo & app icon | The mark is **two linked gold bangles** (no letter, so it survives a name change). App icon / favicon: gold bangles on **emerald** `#0e3a2d`. On the website it appears as a small mark beside the name in the theme's accent colour (bronze on light, soft gold on dark); hidden on phones narrower than 360 px. Owner chose it 2026-12-03 from 12 drafts. |
| D37 | Source price + margin | Every product can keep three prices: **source price** (what it costs at the source), **margin %** (added on top: ₹1,000 + 20% = ₹1,200) and **our price** (= the existing `products.price_paise`, the one the website shows — kept in one place so it can never disagree). Source price + margin live in the private table **`product_pricing`** (one row per product, owner/admin/catalog manager only, never in a storefront view). In the product form, filling both works out the price (rounded to the nearest ₹10); the price stays editable, and if it's changed by hand the stored margin becomes the real one. A price typed by hand has no source price/margin (no row). A margin needs a source price (database check). The supplier panel's margin uses the same meaning. Owner decided 2026-12-14. |
| D38 | Category pages in numbered pages | A category shows **24 pieces per page** (fits the 2/3/4-column grid), newest first, with ← Previous · 1 2 3 … · Next → links (on phones: "Page 2 of 9"). Page 1 is `/c/<path>`, page N is `/c/<path>/page/<N>` — real addresses (not `?page=`) so every page stays a fast cached page and Google can follow them; each page is its own canonical, listed in the sitemap. The database returns just one page (`storefront_category_page`, reads only the public views), so 500 pieces never land in the browser at once. Sub-category tiles and the description show on page 1 only. `/page/1` redirects to the category; a page past the end is 404. "page" can't be used as a category web address. Chosen over infinite scroll / "Load more" for SEO, the back button and a light page. Owner asked 2026-12-14. |
| D41 | Separate admin app (PWA) | The admin can be installed as its **own app, "Saar Admin"**, next to the shop app "Saar" (D36). Own manifest `/admin.webmanifest` (id/start/scope `/admin`, so the two never mix), linked **only** from admin pages; same rings icon on a **dark charcoal** background so the two icons are easy to tell apart; long-press shortcuts: Orders & inquiries, Products. **Install app** in the admin menu (account area): Android/desktop Chrome & Edge open the browser's install prompt; iPhone/iPad shows "Share → Add to Home Screen"; hidden once installed. **Nothing is saved for offline**: the service worker never touches `/admin`, so no private data (orders, phone numbers) stays on the phone; it needs internet. Sign-in works as on the website (on iPhone the installed app asks you to sign in once). Owner asked 2026-12-17. |
| D42 | Category margins | A category can have its own **margin %** (private table **`category_pricing`**, owner/admin/catalog manager only). A sub-category without one uses its parent's, then the grandparent's; **no site-wide default** (no margin up the chain = prices stay). A product with a source price either **follows its main category's margin** (default, `product_pricing.follows_category`) or keeps **its own** (untick "Use the category margin"). Changing a category margin is **preview → Apply**: the preview lists every price that changes, and Apply saves everything in one database transaction (`apply_category_margin`), refusing if anything changed since the preview. Never touched: products with their own margin, prices typed by hand (no source price), **variant prices** (the preview warns). A "was" price no longer higher than the new price is **removed**. A shown price that would become ₹0 is skipped. Moving a following product to another category re-prices it on save. All 120 existing products start as followers (prices unchanged until a margin is applied). The import script still uses a fixed 20%, but imported products follow their category; the category page shows "N products aren't at X% yet → Review and fix". Owner decided 2026-12-17. |
| D40 | Deleting orders & inquiries | **Owner and Admin** can delete orders/inquiries for good (e.g. test or spam ones): a **Delete** button on an item's page, and tick boxes + **Select all on this page** + **Delete selected** on the list (max 100 at once). Always asks to confirm. Sales agents and viewers can't (no button, and the database refuses). Notes and status history are deleted with it. When a contact's **last** inquiry is deleted, the contact (name + mobile) is deleted too. The activity log still records each deletion, like every other staff change. Owner asked 2026-12-16. |
| D39 | Editable header menu + footer; admin "Content" section | The admin menu item **Home page** became **Content** (`/admin/content`), a hub with three parts: **Home page** (D35, now at `/admin/content/home`; `/admin/home` still redirects), **Header menu** and **Footer**. The header links and the footer's two link columns are lists of links: a **category**, a **collection**, or a **custom link** (a page on this site `/…` or an `https://` address, opens in a new tab); optional own words; ↑ ↓ order, hide/show, edit, delete. The footer's words (big line, short text, both column headings, small print, bottom right) are editable; empty = not shown; a column with no links is left out. The logo, search, WhatsApp and dark-mode buttons stay fixed. Links are an explicit list: **a new category is not added to the menu by itself**. A link to a hidden/deleted category or collection disappears from the website (the admin shows a warning). Limits: 10 header links, 20 per footer column. Starting content = exactly what the site showed. Same permissions as the home page (owner/admin/catalog manager). Tables `menu_items` + `site_content`, public views `storefront_menu_items` / `storefront_site_content`. Owner asked 2026-12-15. |
| D36 | Installable app (PWA) | The storefront is a **PWA**: "Install app" / "Add to Home Screen" opens it full-screen like an app (manifest `src/app/manifest.ts` + iPhone tags in the root layout), and a **service worker** (`public/sw.js`, plain JS, no library) keeps it working on a bad connection. Rules: **pages network-first** (always as fresh as the website; the saved copy only when the internet doesn't answer, with a "You're offline … prices and stock may have changed" line), **`/_next/static` + icons + catalogue photos cache-first** (their names change whenever their content does, so a saved copy is never wrong), **never touched:** `/admin`, `/api`, anything not GET, page-data requests, `?query` pages. A never-seen page offline shows `/offline` (noindex) with links to the pages saved on that device. Limits: 40 pages, 150 files, 150 photos per device. Registered only in production builds. No push notifications (maybe later). Owner decided 2026-12-14. |
| D35 | Home page manager (simple CMS) | The home page is built from **sections** managed in **Admin → Home page** (since D39: Admin → Content → Home page) (owner/admin/catalogue manager). Types are the original home blocks: **Hero** (one only, always first, can't be deleted), **Categories** (all main ones or hand-picked), **Products** (like "Currently loved": hand-picked in order, or automatic: Featured / Newest / From a category; "Most visited" after Phase 4), **Spotlight** (heading, text, button, 2 photos), **Quote**. Add as many Products/Spotlight/Quote/Categories sections as wanted; drag (or ↑/↓) to reorder; show/hide; delete. Photos: own upload (same 4:5 WebP pipeline) or a product's photo (links to it). Saving goes live without a publish step (no drafts) and shows within about a minute on Cloudflare (no tag cache yet, owner accepted 2026-12-09); no date scheduling and no separate section pages (owner's choice). Links must be a site path (`/…`) or `https://`. Hidden/unpublished products never appear; empty product sections are skipped. Tables `home_sections` + `home_section_items`, public views `storefront_home_sections` / `storefront_home_section_items`. Owner decided 2026-12-09. |
| D34 | Place order vs Ask a question | The product page has **two buttons**: **Place order** (main) and **Ask a question**; sold-out items show only "Ask when it's back" (the server also refuses orders for sold-out items). Both open the same sheet (WhatsApp or call back); "Place order" adds a **quantity** picker (1–99) and a "No payment now" note. The choice is saved as `inquiries.intent` (`order` / `inquiry`) and both appear on **one** admin page with **Orders / Inquiries** tabs. Each type has its own statuses: inquiry **New → Contacted → Negotiating → Completed / Lost / Spam**; order **New → Confirmed → Shipped → Delivered / Cancelled / Spam** — enforced by the database (`inquiries_status_fits_intent`). Staff can **Switch to order** (one way; status becomes Confirmed; notes/history kept; logged). Owner decided 2026-12-07 (button text "Place order" by owner's choice). |
| D33 | Visible to Google before the domain | The owner chose to let Google index the production site on `shop.saar-store.workers.dev` now and buy a domain later. Added: `sitemap.xml`, JSON-LD (Product + price in ₹ + availability, BreadcrumbList, ItemList, Organization, WebSite search box), share previews with the product photo, Search Console verification tag (`site.googleSiteVerification`). Products with "price on request" get no Product block (Google requires a price) but keep breadcrumbs. Demo/test products should be hidden or deleted before deploying. Decided 2026-12-04. |
| D22 | Storefront freshness | Storefront pages are ISR-cached and rebuilt in the background **at most once a minute** after a change (free, no extra services). Instant refresh after admin saves can be added later with a free Cloudflare D1 tag cache. |

---

## 2. Architecture

```
                 ┌─────────────────────────── Cloudflare (global edge, incl. India) ──────────────────────────┐
Visitor ──HTTPS──►  Static assets (JS/CSS/fonts/images)  → served from edge, free & unlimited               │
                 │  Pre-rendered / cached pages (ISR)     → served from cache, ~no CPU                         │
                 │  Next.js 16 Worker (OpenNext)          → SSR misses, server actions, /api/e, admin           │
                 └───────────────┬───────────────────────────────────────────────────────────────────────────┘
                                 │ (server-side only, secret key never leaves the Worker)
                                 ▼
                 ┌──────────── Supabase (ap-south-1, Mumbai) ────────────┐
                 │  Postgres (RLS on every table) · Auth · Storage        │
                 │  pg_cron jobs: analytics rollups, retention cleanup    │
                 └────────────────────────────────────────────────────────┘
Third parties (browser): Microsoft Clarity (after consent), Cloudflare Turnstile (bot check on inquiry form)
Third parties (links only): wa.me (WhatsApp click-to-chat)
```

### Tech stack
| Layer | Choice | Notes |
|---|---|---|
Status column: ✅ in use · 🕒 planned (not installed yet).

| Layer | Choice | Status | Notes |
|---|---|---|---|
| Framework | **Next.js 16.4** (App Router, RSC, TypeScript strict), React 19.3 | ✅ | `proxy.ts` for `/admin` (OpenNext support is experimental → auth is *also* enforced in every page/action). |
| Hosting adapter | `@opennextjs/cloudflare` + Wrangler | ✅ | Runs the real `next build` output on Workers. |
| Styling | Tailwind CSS v4 + CSS-variable design tokens | ✅ | Light/dark via `data-theme` (saved choice or OS setting). |
| UI components | Custom components (`src/components/`) | ✅ | No component library so far; add Radix primitives only if a complex widget needs it. |
| Motion | **CSS transitions/animations** + one IntersectionObserver | ✅ | Slow easing (≈1–2.4 s), respects `prefers-reduced-motion`. No Framer Motion (keeps JS small). |
| Fonts | `next/font` (self-hosted): Cormorant Garamond + Hanken Grotesk | ✅ | |
| Data/Auth/Storage | Supabase (`@supabase/ssr`, `@supabase/supabase-js`) | ✅ | |
| Validation | Zod 4 (server side on every input) | ✅ | |
| Forms | React `useActionState` + server actions | ✅ | React Hook Form only if a form gets complex (product editor may need it). |
| Admin tables/charts | — | 🕒 | Choose in Phase 2.3/4 (lightweight options first). |
| Search | Postgres full-text + `pg_trgm` + synonyms table (Hinglish) | 🕒 | Schema ready (`search_vector`, trigram index, `search_synonyms`). |
| Bot protection | Cloudflare Turnstile | 🕒 | Phase 3. |
| CI | GitHub Actions: gitleaks, lint, typecheck, Cloudflare build + bundle scan, npm audit | ✅ | Deploy job added with Cloudflare setup. |
| DB tests | pgTAP via `supabase test db` | ✅ | 35 tests. |

### Images (zero-cost strategy)
Supabase Free has **no image transformations**, and we avoid paid image services. So:
- On upload, the **admin panel resizes & converts in the browser** to **4:5 WebP at 600 and 1200 px** (the sizes the custom loader expects; every stored image follows the same `<base>-600.webp` / `<base>-900.webp` / `<base>-1200.webp` convention).
- Files go to Supabase Storage (public bucket for product images only), with long-lived cache headers so Cloudflare caches them at the edge (protects the 5 GB/mo egress).
- `next/image` uses a **custom loader** (`src/lib/images/loader.ts`) that picks the right pre-generated size — no runtime optimization needed.
- Alt text is **required** for every image (SEO + accessibility).

### Free-tier budget guardrails
| Limit | Value | How we stay under |
|---|---|---|
| Workers requests | 100,000 / day | Pages cached; static assets don't count; analytics events batched (1 request per ~several events). |
| Workers CPU | 10 ms / request | Pre-render/ISR all public pages; keep SSR light; I/O wait (DB calls) does not count as CPU. |
| Supabase DB | 500 MB | Raw events kept 90 days → rolled up into daily aggregates kept forever. |
| Supabase Storage | 1 GB | Compressed WebP, capped sizes, orphan cleanup job. |
| Supabase egress | 5 GB / mo | Edge caching of images and pages. |
| Supabase pausing | After 7 days inactivity | Real traffic + a daily scheduled ping. |
| Supabase backups | None on Free | Nightly `pg_dump` via GitHub Actions to a private artifact/repo. |

---

## 3. Information architecture (pages)

### Storefront (public, indexable)
| Route | Purpose |
|---|---|
| `/` | Home: editorial hero, featured edits, category entry points, new arrivals. |
| `/c/[...path]` | Category pages, unlimited depth, e.g. `/c/fashion/women/suits/suit-materials`. 24 pieces per page; page 2+ at `/c/<path>/page/<n>` (D38). Filters by attributes (size, colour, material…), sort. |
| `/p/[slug]` | Product page: gallery, variants, price (or "Price on request"), details, related products, **Place order** + **Ask a question** (D34). |
| `/edits/[slug]` | Curated collections ("Wedding Season Edit", "New Arrivals") — admin-managed. |
| `/search` | Search results (**noindex**, but linked from sitewide search). |
| `/about`, `/contact` | Brand & contact. |
| `/privacy`, `/terms` | Legal (DPDP-aware privacy policy, Clarity/cookie disclosure). |
| `sitemap.xml`, `robots.txt`, `manifest.webmanifest`, OG images | Generated by Next.js. |
| `/offline`, `/sw.js` | PWA (D36): the offline page (**noindex**, not in the sitemap) and the service worker (never cached by browsers or Cloudflare; its own tight CSP). |

Product URLs are flat (`/p/slug`) so moving a product between categories never breaks its URL. Slug changes create automatic **301 redirects**.

### Admin (private, `noindex`, auth-guarded) — `/admin`
Dashboard · Products · Categories · **Home page (sections, D35)** · Attributes · Edits (collections) · Inquiries · Contacts · Analytics · Media library · Redirects · SEO settings · Site settings · Staff & roles · Activity log.

---

## 4. Data model

All tables have `id uuid`, `created_at`, `updated_at`. **RLS enabled on every table, deny-by-default.**

### 4.1 Catalog
```
categories
  parent_id → categories (nullable; unlimited depth)
  name, slug (unique per parent), path (materialized, e.g. "fashion/women/suits")
  description, image, sort_order
  status: active | inactive
  seo_title, seo_description, og_image

attributes                       -- reusable definitions, e.g. Size, Colour, Fabric, Pack quantity
  name, slug, type: text | number | select | multiselect | colour
  options (jsonb, for select types), unit (e.g. "m", "pcs")

category_attributes              -- which attributes a category uses (inherited by children)
  category_id, attribute_id, is_filterable, is_variant_axis, sort_order

products
  name, slug (unique), short_description, description (rich text)
  primary_category_id → categories
  brand (nullable)
  price_mode: show | on_request | hidden
  price, compare_at_price (nullable)     -- INR, stored in paise (integer)
  track_stock: bool (default false), stock_qty (nullable)
  availability: in_stock | out_of_stock | made_to_order | coming_soon
  status: draft | active | inactive | archived
  is_featured, publish_at (scheduled publishing)
  seo_title, seo_description, og_image
  search_vector (generated tsvector)

product_categories               -- many-to-many (D5)
  product_id, category_id

product_attribute_values         -- non-variant attributes, e.g. Fabric = Cotton
  product_id, attribute_id, value

product_variants                 -- OPTIONAL; a product may have zero variants
  product_id, sku, options (jsonb, e.g. {"size":"M","colour":"Ivory"})
  price_override (nullable), track_stock, stock_qty, availability, status, sort_order

product_images
  product_id, variant_id (nullable), storage_path, widths[], alt (required), sort_order

edits (collections) + edit_products
  name, slug, description, hero_image, status, sort_order

product_sourcing   🔒 ADMIN-ONLY TABLE (never exposed to storefront)
  product_id, source_type: amazon | flipkart | local_shop | wholesaler | manufacturer | other
  source_name, source_url, contact_phone, cost_price, notes

product_pricing    🔒 ADMIN-ONLY TABLE (D37, one row per product; none = price typed by hand)
  product_id, source_price, margin_percent        -- our price = products.price
  follows_category (D42: true = uses the category margin when one is set)

category_pricing   🔒 ADMIN-ONLY TABLE (D42, one row per category with its own margin)
  category_id, margin_percent                     -- none = uses the parent's

redirects
  from_path, to_path, status_code (301/308)

search_synonyms
  term, synonyms[]                -- "ghadi" → ["watch"], "kurti" → ["kurta","top"]

home_sections                     -- the home page, top to bottom (D35)
  type: hero | categories | products | spotlight | quote   (only one hero; it can't be deleted)
  is_visible, sort_order, content (jsonb, checked by Zod in src/lib/home/schema.ts)

home_section_items                -- hand-picked products (Products sections) or categories (Categories sections)
  section_id → home_sections, product_id | category_id (exactly one), sort_order

menu_items                        -- header menu + the two footer link columns (D39)
  menu: header | footer_1 | footer_2, kind: category | edit | link,
  category_id | edit_id | href (/… or https:// only), label (own words, optional for category/edit),
  is_visible, sort_order          (max 10 header links, 20 per footer column)

site_content                      -- non-product words, one row per block: 'footer' (D39)
  key, content (jsonb, checked by Zod in src/lib/site-content/schema.ts)
```

**Why sourcing is a separate table:** the storefront reads products through a policy that allows only `active` rows and safe columns. `product_sourcing` has **no public policy at all**, so even a buggy query from the website cannot read it.

### 4.2 People & inquiries
```
visitors                         -- anonymous, one per browser (first-party cookie uuid)
  id, first_seen_at, last_seen_at
  first_referrer, first_utm (jsonb), first_landing_path
  device_type, browser, os, country, region, city
  contact_id → contacts (nullable; set once they share a phone)
  user_id → users (nullable; set when they sign up — later phase)

contacts                         -- anyone who shared a phone number (visitor or user)
  phone_e164 (unique), name, first_seen_at, last_inquiry_at
  tags[], notes (staff-only)

inquiries
  ref_code (short, human-friendly, e.g. "INQ-7K3P")
  visitor_id → visitors
  contact_id → contacts (nullable — phone is optional, D4)
  user_id → users (nullable — later phase)
  intent: inquiry | order (D34) · switched_to_order_at (nullable)
  product_id, variant_id (nullable), quantity (nullable; orders 1–99), message (nullable)
  name (nullable), phone_e164 (nullable)
  source_path, referrer, utm (jsonb)
  status: new | contacted | negotiating | converted | lost | confirmed | shipped | delivered | cancelled | spam
          (inquiry uses new/contacted/negotiating/converted/lost/spam; order uses new/confirmed/shipped/delivered/cancelled/spam)
  assigned_to → staff (nullable)
  internal_notes, status_history (separate table)

users  (LATER PHASE — WhatsApp-verified customers)
  auth_user_id → auth.users, first_name, last_name, phone_e164 (verified)
wishlists / saved_items (LATER PHASE)
```

**How identity links up (the "one journey" model):**
1. First visit → `visitors` row created (anonymous cookie id).
2. Inquiry **without** phone → `inquiries.visitor_id` only. WhatsApp chat still opens; the `ref_code` in the prefilled message lets staff match the chat to the inquiry.
3. Inquiry **with** phone → find-or-create `contacts` by phone; link inquiry + visitor to it. Same phone from another device = same contact, full history visible.
4. Later signup (WhatsApp-verified) → `users` row; linked to the same `contact` by phone and to all `visitors` that contact used. Nothing is lost.

### 4.3 Staff, roles, audit
```
staff
  auth_user_id → auth.users, full_name, email, phone_e164
  role: owner | admin | catalog_manager | sales_agent | viewer
  is_active, must_change_password, last_login_at

audit_log
  staff_id, action, entity_type, entity_id, before (jsonb), after (jsonb), ip, at
```

| Capability | owner | admin | catalog_manager | sales_agent | viewer |
|---|:-:|:-:|:-:|:-:|:-:|
| Manage staff & roles | ✅ | — | — | — | — |
| Site settings, SEO settings, redirects | ✅ | ✅ | — | — | — |
| Products, categories, attributes, edits, media | ✅ | ✅ | ✅ | — | — |
| View sourcing (cost, supplier) | ✅ | ✅ | ✅ | — | — |
| Inquiries & contacts (full phone numbers) | ✅ | ✅ | — | ✅ | — |
| Delete orders & inquiries (D40) | ✅ | ✅ | — | — | — |
| Analytics dashboards | ✅ | ✅ | ✅ | ✅ | ✅ |
| Activity log | ✅ | ✅ | — | — | — |

Roles are enforced **in the database (RLS)** *and* in server code — never only in the UI.

### 4.4 Analytics
```
events (raw, retained 90 days)
  visitor_id, session_id, type, path, product_id, category_id, edit_id
  referrer, utm (jsonb), device_type, country, city, props (jsonb), at

daily_metrics (rollup, kept forever)
  date, dimension (product | category | edit | source | search_term | city | device), key
  views, unique_visitors, whatsapp_clicks, inquiries
```

---

## 5. Inquiry flow (UX)
1. Visitor taps **Place order** or **Ask a question** on a product (optionally after picking a variant).
2. A soft bottom sheet opens: *Name (optional), WhatsApp number (optional), message (optional)* + invisible Turnstile check.
   - Copy example (Hinglish touch): "Bas ek click — we'll reply on WhatsApp."
3. Server action validates (Zod), rate-limits, saves the inquiry, returns `ref_code`.
4. Browser opens `https://wa.me/<business number>?text=…` prefilled with: product name, variant, product link, `ref_code`.
5. Admin sees it instantly in **Inquiries** with the visitor's journey (source, pages viewed, products viewed).

WhatsApp click-to-chat links are free and require no API.

---

## 6. SEO plan
- **Rendering:** all public pages statically generated / ISR; admin saves ask for a refresh; on Cloudflare a change shows within about a minute (instant would need the D1 tag cache, not set up). The PWA adds no extra delay (D36: pages are network-first).
- **Metadata API:** unique `title`, `description`, canonical URL, Open Graph + Twitter cards per page; admin-editable overrides with live SERP preview & character counters.
- **Structured data (JSON-LD):** `Product` (+ `Offer` only when price is shown; `availability`), `BreadcrumbList`, `ItemList` on category pages, `Organization` + `WebSite` with `SearchAction` on home.
- **Sitemaps:** auto-generated, split by type (categories, products, edits), with `lastModified`. Only `active` + published items.
- **robots.txt:** allow storefront; disallow `/admin`, `/api`, `/search?*` params. Admin pages also send `noindex`.
- **Clean URLs & redirects:** human slugs, automatic 301 on slug change, no duplicate-content filter URLs (filtered category views use `noindex` or canonical to the base category).
- **Performance = SEO:** target Lighthouse ≥ 95 and passing Core Web Vitals on mobile (LCP < 2.5s, INP < 200ms, CLS < 0.1). Fonts self-hosted, images pre-sized, minimal client JS on storefront.
- **Accessibility:** semantic HTML, keyboard navigation, contrast-safe colours in both themes, required alt text.
- **Launch hygiene:** the production site on `shop.saar-store.workers.dev` is **visible to Google since 2026-12-04** (D33); local, previews and Vercel stay noindex. When the domain is bought, the site moves with 301 redirects + Search Console "Change of address" (DEPLOYMENT.md §7).
- **Content:** each category gets an editorial intro paragraph (admin-editable); Hinglish synonyms help on-site search.

---

## 7. Analytics plan

### Our own tracking (first-party, free, no personal data)
Events sent in batches via `navigator.sendBeacon` to `/api/e`, validated and rate-limited:

| Event | When | Key props |
|---|---|---|
| `page_view` | Every page | path, referrer, UTM |
| `category_view` | Category page | category, depth |
| `product_view` | Product page | product, primary category, price_mode |
| `product_impression` | Product card ≥50% visible ≥1s | product, list (category/edit/home/related), position |
| `product_click` | Card clicked | product, list, position |
| `variant_select` | Variant chosen | product, options |
| `gallery_interact` | Image swipe/zoom | product, image index |
| `search` | Search submitted | term, results count |
| `filter_apply` | Filter used | category, attribute, value |
| `inquiry_open` | Inquiry sheet opened | product |
| `inquiry_submit` | Inquiry saved | product, phone_provided (bool) |
| `whatsapp_click` | WhatsApp opened | product |
| `scroll_depth` | 25/50/75/100% | path |
| `engaged_time` | On page hide | path, seconds active |

Geo (country/city) comes from Cloudflare's request metadata on the server — no IP addresses are stored. Obvious bots are filtered by user agent.

### Admin dashboard
Top categories & products (views, unique visitors, inquiries, view→inquiry rate) · traffic sources & UTM campaigns · search terms (incl. **searches with zero results** = demand signals) · funnel: impression → click → view → inquiry → WhatsApp · device & city breakdown · trend lines by day/week · "rising" products.

### Microsoft Clarity
Free session replays + heatmaps + rage/dead-click detection. Loaded **only after cookie consent** via a minimal, on-brand consent bar. Input fields are masked; admin pages never load Clarity.

---

## 8. Security requirements
> These are requirements. Their done/not-done status is tracked in [`ROADMAP.md`](ROADMAP.md) (Phase 0 and each feature). Notes: staff password rule is min 8 characters (D14); Dependabot PRs replaced by direct updates + `npm audit` (D16).

- **Two-key model:** browser only gets the Supabase URL + **publishable** key (safe by design, protected by RLS). The **secret key** lives only in Cloudflare Worker secrets (`wrangler secret`) and modules marked `import "server-only"`.
- No secrets in git: `.env*` in `.gitignore`, `.env.example` with placeholders only, **gitleaks** in pre-commit + CI, GitHub secret scanning enabled.
- Build check that fails if any non-`NEXT_PUBLIC_` secret name appears in client bundles.
- **RLS on every table**, deny-by-default; storefront reads only `active`/published rows via restricted policies/views; `product_sourcing`, `product_pricing`, `category_pricing`, `contacts`, `inquiries`, `staff`, `audit_log` have no public access.
- Authorization checked **inside every server action and route handler** (not only in `proxy.ts`).
- Staff accounts created only by the owner (public signup disabled); temporary password + forced change on first login; min-8-character passwords (D14); login rate limiting.
- Zod validation on all inputs; parameterized queries only (Supabase client); rich text sanitized.
- Inquiry & event endpoints: Turnstile, per-visitor/IP rate limits, payload size caps.
- Upload validation: MIME sniffing, size limits, image-only bucket, randomized filenames.
- Security headers: strict **CSP with nonces**, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors 'none'`.
- Cookies: `HttpOnly`, `Secure`, `SameSite=Lax`; visitor cookie contains only a random id.
- PII minimization: phone numbers visible only to roles that need them; no IP storage; data retention jobs.
- **Service worker (D36):** never handles `/admin`, `/api` or non-GET requests, never saves `?query` pages, and only saves public storefront pages, build files and catalogue photos, so nothing private is ever stored on a visitor's device. `/sw.js` is served `no-store` with CSP `default-src 'none'; connect-src 'self' https://*.supabase.co`.
- Audit log of every admin write.
- `npm audit` in CI; dependencies updated directly on `main` (D16).

---

## 9. Email (admin auth)
- Supabase's built-in email only delivers to project team addresses, at ~2 emails/hour — fine for the owner during setup, not for production.
- **Now:** owner creates staff accounts directly (no email needed); password resets done by owner from Staff page.
- **After the domain is bought:** connect **Resend** (free: 3,000 emails/month, 100/day, SMTP relay) as Supabase's custom SMTP → self-service password reset emails from `no-reply@<domain>`.

---

## 10. Build phases
> Detailed, checkbox-level progress for every phase: [`ROADMAP.md`](ROADMAP.md).

| Phase | Scope | Exit criteria |
|---|---|---|
| **0. Foundation** | Repo, Next.js 16 + TS + Tailwind, OpenNext/Wrangler, Supabase project (Mumbai), env/secrets setup, CI with gitleaks, security headers. | Hello-world deployed on `*.workers.dev`, CI green, no secrets in repo. |
| **1. Design system & storefront shell** | Tokens, typography, motion language, light/dark, header/footer/nav, home, category, product pages with seed data. | Owner approves the look & feel on real devices. |
| **2. Catalog backend + admin** | Steps: 2.1 login/roles/shell · 2.2 categories · 2.3 products (variants, images, sourcing) · 2.4 storefront on real data · 2.5 collections, attributes, staff, activity log, redirects, settings. | Owner can build the full catalog without touching code. |
| **3. Inquiries** | Inquiry sheet, Turnstile, WhatsApp handoff, contacts, admin inquiry inbox with statuses & visitor journey. | End-to-end inquiry works on mobile. |
| **4. Analytics** | Event tracking, rollups, admin dashboards, consent bar, Clarity. | Dashboard shows real data; free-tier usage within budget. |
| **5. SEO & launch** | Metadata, JSON-LD, sitemaps, OG images, performance tuning, search + synonyms, legal pages, domain + Search Console. | Lighthouse ≥95 mobile, rich-results test passes, indexed. |
| **6. Later** | WhatsApp reverse-verification signup, wishlist, saved items, Resend email. | — |

---

## 11. Open items
- [ ] **Final brand name + domain.** Working name **Saar** (D19). Other ideas considered: Thingery, Kurato, Oddment, Aisle Nine, Haatbox, Shelfwise, Tatva, Kosha, Mool, Nidhi. Check search competition ("Saar" is also a German region) and domain availability.
- [x] Font pairing & colour palette — approved with the Phase 1 design (2026-11-30).
- [ ] First launch categories and real products with photos (owner).
- [ ] Business WhatsApp number (owner has one) — needed in Phase 3.
- [ ] **Rotate the Supabase secret key before launch** (current one was shared in chat during setup on 2026-11-26). Supabase → Settings → API Keys → create new secret key → update `.env.local`, `.dev.vars`, `wrangler secret put` → delete old key.
