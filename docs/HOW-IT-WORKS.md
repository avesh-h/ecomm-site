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
- **We call Supabase from the server, not the browser.** That lets us check permissions and validate input first.
- **Two keys:**

  | Key | Who sees it | Where it lives |
  |---|---|---|
  | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Anyone (safe because of RLS) | Built into the app |
  | `SUPABASE_SECRET_KEY` | **Server only**, never the browser | Laptop: `.env.local` · Cloudflare: encrypted secret |

- **Singapore vs Mumbai.**
  - Your internet provider decides which Cloudflare city you reach (often Singapore on the free plan). It can't be selected, and we stay on the free plan.
  - Cached pages are still fast, and the database itself is in Mumbai.

---

## 5. Daily workflow (code changes)

All commands run in **`~/aws-learning/ecomm`**.

| Step | Command | What it does |
|---|---|---|
| 1. Start | `npm run dev` | Runs the site at http://localhost:3000 (admin: `/admin/login`) |
| 2. Change code | (edit files) | The page reloads by itself |
| 3. Check | `npm run lint && npm run typecheck` | Finds code mistakes and type errors |
| 4. *(Optional)* Test like production | `npm run preview` | Runs the site in Cloudflare's real runtime at http://localhost:8787. Use it for admin or server changes |
| 5. Save | `git add -A && git commit -m "what changed"` | Saves the change in git |
| 6. Push | `git push` | Sends it to GitHub, which runs the **4 checks** below |
| 7. Go live | `npm run deploy` | Builds, scans for leaked keys, and uploads to Cloudflare (~1 min) |

**The 4 GitHub checks on every push** (see the *Actions* tab: ✅ = good, ❌ = something to fix):
1. No passwords or keys in the code
2. No code errors (lint and type check)
3. The app builds for Cloudflare, with no keys in browser files
4. No known security problems in packages

**Live site:** https://storefront.avesh-blog.workers.dev

**Secrets on Cloudflare** (only needed for a new secret): `npx wrangler secret put NAME`, then paste the value. Or use the dashboard: *Workers & Pages → storefront → Settings → Variables and Secrets*.

---

## 6. Database changes (separate, on purpose)

**Why separate?** Code has no data inside, so a bad deploy is fixed by redeploying. The database holds your products and inquiries, so a bad change can **lose data**.

**Where the database code lives:**
- `supabase/migrations/`: numbered SQL files, applied in order, each exactly once
- `supabase/tests/database/`: security tests

| Step | Command | What it does |
|---|---|---|
| 1. New change | `npx supabase migration new add_something` | Creates an empty SQL file in `supabase/migrations/` |
| 2. Write SQL | (edit the new file) | e.g. `alter table products add column …;` |
| 3. Start a local DB | `npx supabase start -x realtime,studio,edge-runtime,logflare,vector,imgproxy,supavisor` | A throwaway copy of Supabase in Docker (needs Docker running) |
| 4. Apply locally | `npx supabase db reset --local` | Rebuilds the local DB from **all** migrations |
| 5. Test | `npx supabase test db` | Runs the security tests; all must pass |
| 6. Preview on the real DB | `npx supabase db push --remote --dry-run` | Shows what *would* change, without changing anything |
| 7. Apply to the real DB | `npx supabase db push --remote` | Applies the new migration to the live database (Mumbai) |
| 8. Stop the local DB | `npx supabase stop` | Frees up Docker |
| 9. Save | `git add -A && git commit -m "…" && git push` | The migration file goes into git like code |

**Golden rules:**
- ❌ Don't edit tables in the Supabase dashboard. The change wouldn't be in git.
- ❌ Never edit a migration that's already been applied. Make a new one.
- ✅ When unsure, ask the AI agent to do the database change. It follows these steps.

If step 3 complains about `postgrest:v17.1`, run `echo -n v16.1 > supabase/.temp/rest-version` and try again.

---

## 7. Lost? Look here

| Question | File |
|---|---|
| What's done, what's next? | [`ROADMAP.md`](ROADMAP.md) |
| What are we building and why? | [`SPEC.md`](SPEC.md) |
| Where is the code for X? Coding rules? | [`DEVELOPMENT.md`](DEVELOPMENT.md) |
| Hosting, secrets, CI/CD details | [`DEPLOYMENT.md`](DEPLOYMENT.md) |
