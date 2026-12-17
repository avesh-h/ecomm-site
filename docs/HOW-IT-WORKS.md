# How It Works — the simple guide

> Start here if you forget how things fit together. Short on purpose.
> Deeper details: [`DEVELOPMENT.md`](DEVELOPMENT.md) · [`DEPLOYMENT.md`](DEPLOYMENT.md) · Progress: [`ROADMAP.md`](ROADMAP.md)

---

## 1. The mental model: 3 boxes

```
  BROWSER  ───►  CLOUDFLARE (Next.js)  ───►  SUPABASE (Mumbai)
  (user)         "the app + backend"         "the database"
```

> **Browser asks → Cloudflare thinks → Supabase remembers.**

| Box | What it does |
|---|---|
| **Browser** | Shows pages, sends clicks and forms |
| **Cloudflare Workers** | Runs our Next.js code: pages + server actions (our backend). Serverless like AWS Lambda, but **no cold starts** |
| **Supabase** | Postgres database + login (Auth) + photo storage. **RLS rules inside Postgres** decide who can see or change what |

---

## 2. Example: a visitor opens a product page

```
Visitor ──► Cloudflare: "Is this page already cached?"
                │
                ├─ YES ──► send cached HTML  ⚡ fast, no database call (most visits)
                │
                └─ NO ───► Next.js builds the page ──► Supabase (read products)
                           └─► save it in the cache ──► send to visitor
```

## 3. Example: you save a product in the admin

```
You click "Save"
   │
   ▼
Browser ──► Cloudflare: server action runs
              1. Are you logged-in staff with permission?  (requireStaff)
              2. Is the input valid?                        (Zod)
              3. Save ──────────────────────────────► Supabase
                                                      4. RLS double-checks
                                                      5. Writes the row
              6. Clear the cached page ◄──────────────  "ok"
   ◄──────────  "Saved ✓"
Next visitor sees the updated product
```

> On the live Cloudflare site, cached pages refresh by themselves **within about a minute** after a save. The first visit after that triggers the rebuild, and the next visit shows the change. Instant refresh can be added later (D22).

> **Supabase sleeps after 7 quiet days** (free plan). A small GitHub job ("Keep Supabase awake") reads from the database once a day so that never happens, and GitHub emails you if it fails. If it ever does sleep: Supabase dashboard → your project → **Resume project**.

> **Deploy at most about 3 times a day.** Each deploy saves every page into Cloudflare's cache storage (KV), and the free plan allows 1,000 saves a day. Go over and page updates stop showing until 5:30 am India time. After each deploy, old copies are cleaned out automatically (`npm run cf:kv-cleanup`, which you can also run by hand).

**Rule:** pages come from the **cache** when possible. Every **write** goes through the **server**, and Supabase **double-checks** permissions.

---

## 4. Key facts to remember

- **Cloudflare Workers is serverless.**
  - Your code runs in V8 sandboxes, not Node.js, though most Node APIs work.
  - **workerd** is the runtime; **wrangler** is just the CLI.
- **There's no separate backend.** Next.js server actions and route handlers *are* the backend, and they run on Cloudflare.
- **Supabase gives each table an instant REST API.**
  - In code we write `supabase.from("products").select(...)`.
  - `supabase-js` turns that into an HTTPS request, Supabase turns the request into SQL, and Postgres applies the RLS rules.
- **Long categories come in pages of 24** (newest first), with page numbers at the bottom. Page 2 lives at `/c/<category>/page/2`. Because of this, **"page" can't be a category's web address**.
- **WhatsApp numbers for inquiries** are set in the admin: a default in **Settings**, and optionally per category or per product (the most specific one wins).
- **Admin → Content is where the website's words and menus live.** It has three parts:
  - **Home page**: the sections (below).
  - **Header menu**: the links at the top of every page (on phones, inside "Menu"). Add a category, a collection or your own link, change the words, order them with ↑ ↓, hide or delete. **A new category doesn't appear in the menu by itself**: add it here when you want it.
  - **Footer**: the big line, the short text, the two link columns (with their headings) and the small print at the bottom.
- **The home page is edited in Admin → Content → Home page.** It's a list of sections, top to bottom: the hero (the big headline at the top, always first), category tiles, product rows like "Currently loved", spotlight blocks and quotes.
  - **Edit** a section to change its words, buttons, photos or products. Saving shows on the website within about a minute: the site keeps a fast saved copy of each page and refreshes it after a visit or two. A hard reload doesn't speed it up (it only clears your browser).
  - **Add** a section (e.g. "Winter special"): pick the products yourself, or let it fill automatically with featured, newest or one category's products.
  - **Drag ⠿** (or use ↑ ↓ on a phone) to change the order. **Hide** keeps a section without showing it; **Delete** removes it.
  - Photos can be your own upload or a product's photo (clicking it opens that product). Hidden or draft products never show, even if picked.
- **Two buttons on each product: "Place order" and "Ask a question".** Both open the same short form (WhatsApp or call back). "Place order" also asks how many. Nothing is paid on the website. Sold-out items only show "Ask when it's back".
- **Everything lands in Admin → Inquiries** (the page is titled "Orders & inquiries"), marked **Order** (gold) or **Inquiry**. Use the tabs to see one kind. Open one to call or WhatsApp the customer, change its status and add notes. Each change shows who made it and when.
  - Inquiry steps: New → Contacted → Negotiating → Completed (or Lost / Spam).
  - Order steps: New → Confirmed → Shipped → Delivered (or Cancelled / Spam).
  - If someone asked a question and then decides to buy, press **Switch to order**. It becomes an order (status Confirmed) and keeps its notes. This can't be undone.
  - **Deleting (owner and admin only):** open one and press **Delete**, or on the list tick the boxes (or "Select all on this page") and press **Delete selected**. It asks first, then removes them for good with their notes and history. If that was the customer's last inquiry, their saved name and mobile are removed too. Tip: search or filter first (e.g. by date), then "Select all on this page", to clear many test orders quickly.
- **Pricing with a margin:** in a product's **Price** box, fill **Source price** (what it costs you) and **Margin %**, and the Price is worked out for you (₹1,000 + 20% = ₹1,200, rounded to ₹10). You can still change the Price; the margin then updates to the real one. Leave both empty to just type a price. Source price and margin are private: only owner, admin and catalogue managers see them, never visitors.
- **Margin for a whole category:** open a category → **Margin 🔒** → type e.g. 20 → **Preview new prices**. You see every price that will change. Nothing is saved until you press **Apply**. Sub-categories without their own margin use the parent's. Products follow their category's margin unless you untick **Use the category margin** on the product (then it keeps its own). Prices typed by hand and variant prices are never changed. If a crossed-out "was" price would no longer be higher, it's removed.
- **Adding staff (owner only):** Admin → **Staff** → Add staff. Enter their name, email and role, and copy the temporary password shown (it appears only once). Send it to them privately. They sign in at `/admin/login` and choose their own password. To remove someone, **turn off access**: they're signed out at once and can't sign back in.
- **Google:** the live site is visible to Google (since 2026-12-04). Google finds pages through `/sitemap.xml`. Each product page also tells Google its price, stock and breadcrumbs. Check progress in Google Search Console, or search `site:shop.saar-store.workers.dev`. When you buy a domain, only one setting changes, plus a redirect (see DEPLOYMENT.md §7).
- **Logo:** two linked gold bangles. In the browser tab and on phone home screens it's gold on emerald green; next to the name on the website it takes the site's bronze/gold colour, so it suits both light and dark mode.
- **When something goes wrong, you're told.** After an admin action a short message appears at the bottom: ✓ for done, ! for a problem, which stays until you close it. If you made a typo in a form, the problem is shown next to the field and what you typed is kept. If the database can't be reached, you see "We couldn't load this just now" with a **Try again** button, never fake empty data.
- **Spam protection on inquiries:** a hidden trap field, a "too fast" check, and limits (5 per visitor per 10 minutes, 3 per mobile per hour, 100 for the whole site per 10 minutes). The database enforces the limits itself, so bots can't sneak through by sending many at once.
- **All website content comes from the database.** There's no hard-coded catalogue, so add, edit or delete products and categories in the admin.
- **We call Supabase from the server, not the browser.** That lets us check permissions and validate input first.
- **Two keys:**

  | Key | Who sees it | Where it lives |
  |---|---|---|
  | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Anyone (safe because of RLS) | Built into the app |
  | `SUPABASE_SECRET_KEY` | **Server only**, never the browser | Laptop: `.env.local` · Cloudflare: encrypted secret |

- **Singapore vs Mumbai.**
  - Your internet provider decides which Cloudflare city you reach (often Singapore on the free plan). It can't be selected, and we stay on the free plan.
  - Cached pages are still fast, and the database itself is in Mumbai.

- **The website is also an app (PWA).** On Android, Chrome → ⋮ → **Install app**; on iPhone, Safari → Share → **Add to Home Screen**. It opens full-screen with the Saar icon. It's the same website (nothing to publish to an app store, and every deploy updates it).
  - A small file, the **service worker** (`public/sw.js`), runs inside the visitor's browser and decides, for each request, "ask the internet" or "use the copy saved on this phone".
  - **Pages and prices always come from the internet first**, so the app is exactly as fresh as the website (the same "about a minute" after you save). The saved copy is used only when there's no internet, with a line saying "You're offline … prices and stock may have changed".
  - **Photos and the site's code files** are kept on the phone, so repeat visits are faster and use less data. They can't go out of date: a new photo or a new deploy always has a new file name.
  - A page they've never opened shows a calm "You're offline" page with **Try again** and the pages saved on that device.
- **The admin is a separate app, "Saar Admin"** (dark icon, so you can tell it from the shop's green one). On your phone open `…/admin`, sign in, open **Menu** and tap **Install app**. Android shows the install box; on iPhone it shows the steps (Safari → Share → **Add to Home Screen**). It opens straight to the admin. You can also use the browser's own menu while on any admin page. It needs internet: nothing private (orders, phone numbers) is saved on the phone.
  - Saved data lives on the visitor's phone only (the browser's Cache Storage, at most about 40 pages + 150 files + 150 photos). The admin and anything private are never saved.

---

## 5. Daily workflow (code changes)

All commands run in **`~/aws-learning/ecomm`**.

| Step | Command | What it does |
|---|---|---|
| 1. Start | `npm run dev` | Runs the site at http://localhost:3000 (admin: `/admin/login`) |
| 2. Change code | (edit files) | The page reloads by itself |
| 3. Check | `npm run lint && npm run typecheck` | Finds code mistakes and type errors |
| 3b. Test | `npm run test:e2e` | Opens a real (hidden) Chrome and clicks through the admin and website: 36 checks in ~5 min (incl. phone sizes), using your running `npm run dev` (or it starts one). Creates "TEST" data and deletes it afterwards. If a run is interrupted: `npm run test:e2e:cleanup` |
| 4. *(Optional)* Test like production | `npm run preview` | Runs the site in Cloudflare's real runtime at http://localhost:8787. Use it for admin or server changes |
| 5. Save | `git add -A && git commit -m "what changed"` | Saves the change in git |
| 6. Push | `git push` | Sends it to GitHub, which runs the **4 checks** below |
| 7. Go live | `npm run images:backfill` then `npm run deploy` | Makes sure every photo has all its sizes, then builds, scans for leaked keys, and uploads to Cloudflare (~1 min) |

**Adding a new test:** add a file in `tests/e2e/` (copy an existing one). Name anything it creates "TEST …" so it's cleaned up automatically. See `DEVELOPMENT.md` → Browser tests.

**The 4 GitHub checks on every push** (see the *Actions* tab: ✅ = good, ❌ = something to fix):
1. No passwords or keys in the code
2. No code errors (lint and type check)
3. The app builds for Cloudflare, with no keys in browser files
4. No known security problems in packages

**Live site:** https://shop.saar-store.workers.dev

**Secrets on Cloudflare** (only needed for a new secret): `npx wrangler secret put NAME`, then paste the value. Or use the dashboard: *Workers & Pages → storefront → Settings → Variables and Secrets*.

---

## 6. Database changes (separate, on purpose)

**Why separate?** Code has no data inside, so a bad deploy is fixed by redeploying. The database holds your products and inquiries, so a bad change can **lose data**.

**Right now (until launch)** our one Supabase project is also our **test database**, so changes are tested directly on it. There's no Docker or local copy (decision D21).

**Where the database code lives:**
- `supabase/migrations/`: numbered SQL files, applied in order, each exactly once
- `supabase/tests/database/`: security tests

| Step | Command | What it does |
|---|---|---|
| 1. New change | `npx supabase migration new add_something` | Creates an empty SQL file in `supabase/migrations/` |
| 2. Write SQL | (edit the new file) | e.g. `alter table products add column …;` |
| 3. Preview | `npx supabase db push --remote --dry-run` | Shows what *would* change, without changing anything |
| 4. Apply | `npx supabase db push --remote` | Applies the new migration to the database |
| 5. Test | `npx supabase test db --remote` | Runs the security tests on the database. They clean up after themselves |
| 6. Save | `git add -A && git commit -m "…" && git push` | The migration file goes into git like code |

**Always add `--remote`.** Without it, these commands target a local copy that we don't use.

**Golden rules:**
- ❌ Don't edit tables in the Supabase dashboard. The change wouldn't be in git.
- ❌ Never edit a migration that's already been applied. Make a new one.
- ✅ When unsure, ask the AI agent to do the database change. It follows these steps.
- 🚀 **Before launch:** create a fresh Supabase project for the real site and apply all migrations to it. This one stays as the test database.

---

## 7. Lost? Look here

| Question | File |
|---|---|
| What's done, what's next? | [`ROADMAP.md`](ROADMAP.md) |
| What are we building and why? | [`SPEC.md`](SPEC.md) |
| Where is the code for X? Coding rules? | [`DEVELOPMENT.md`](DEVELOPMENT.md) |
| Hosting, secrets, CI/CD details | [`DEPLOYMENT.md`](DEPLOYMENT.md) |
