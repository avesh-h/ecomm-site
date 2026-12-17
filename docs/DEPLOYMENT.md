# Deployment

> How the site is hosted, how code reaches production, and where secrets live.
> Progress checkboxes for deployment work are in [`ROADMAP.md`](ROADMAP.md) → "Ops & infrastructure".

## 1. Architecture

```
                         ┌─────────────────────────────────────────────┐
  Visitor (India) ──────►│  CLOUDFLARE WORKERS (nearest city)          │
                         │                                             │
                         │  1. Static files (JS, CSS, fonts, /public)  │
                         │     → served free, unlimited, never run code│
                         │  2. Pre-built / ISR-cached pages            │
                         │     → served from cache, ~no CPU            │
                         │  3. Next.js 16 server code (via OpenNext)   │
                         │     → admin, login, inquiries, events       │
                         └───────────────┬─────────────────────────────┘
                                         │ server-side only — the secret
                                         │ key never reaches browsers
                                         ▼
                         ┌─────────────────────────────────────────────┐
                         │  SUPABASE  storefront-prod  (Mumbai)        │
                         │  Postgres + RLS · Auth · Storage            │
                         └─────────────────────────────────────────────┘

  Browser third parties (later): Microsoft Clarity (after consent), Cloudflare Turnstile
  Link-outs: wa.me (WhatsApp click-to-chat, free)
```

**Why this shape** (decision D8 in `SPEC.md`):
- Cloudflare Workers run in V8 isolates, which start in milliseconds, so there are **no cold starts**, unlike Lambda-based hosts.
- Commercial use is allowed on the free plan. Vercel's free plan is non-commercial.
- Static assets are free and unlimited, and Cloudflare has locations in Indian cities.
- OpenNext (`@opennextjs/cloudflare`) runs the **real** `next build` output on Workers.
- Supabase is in Mumbai, close to customers, and provides Postgres with row-level security, Auth and Storage on its free plan.

**Free-plan limits to respect:**
- Workers: 100k requests/day and 10 ms CPU per request (I/O waits don't count). Max 100 workers (we use 1: `shop`; old `storefront` + `backend` deleted 2026-12-17).
- Workers KV (page cache `NEXT_INC_CACHE_KV`): 100k reads, **1,000 writes**, 1,000 deletes per day, 1 GB storage. Each deploy writes ~260 keys (one per page), so **keep to about 3 deploys a day**; over 1,000 writes, cache saves fail until 00:00 UTC (05:30 IST) and admin changes may not show until then. 14 Dec 2026 hit 1,120.
- Old cache copies: every deploy stores pages under a new build id and OpenNext never removes the old ones. `npm run deploy` now ends with `npm run cf:kv-cleanup` (`scripts/kv-cleanup.mjs`): deletes keys of builds other than the live one, max 900 per run, only after checking that `.next/BUILD_ID` is the build live on the site; it never fails a deploy. Run it by hand on later days if it says keys are left.
- Supabase: 500 MB database, 1 GB storage, 5 GB egress/month. A free project pauses after 7 idle days: `.github/workflows/keep-alive.yml` reads one row from a public view once a day (Supabase asks for "a few requests each day"; visitors add the rest) (needs the GitHub variables `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) and fails (GitHub emails you) if Supabase doesn't answer. If it ever is paused: Supabase dashboard → project → **Resume project** (a few minutes; possible for up to 1 year).

Mitigations are in `SPEC.md` §2. The upgrade path is Cloudflare Workers Paid at $5/month.

## 2. Environments

| Environment | URL | Purpose | Data |
|---|---|---|---|
| Local dev | `http://localhost:3000` (`npm run dev`) | Day-to-day development | storefront-prod via `.env.local` — **also the test database until launch (D21)** |
| Local Cloudflare runtime | `http://localhost:8787` (`npm run preview`) | Verify server/admin code in `workerd` before deploying | same |
| **Vercel (temporary)** | owner's Vercel project | Quick visual review only. **Not for launch** (free plan is non-commercial) | storefront-prod |
| **Cloudflare (production)** | **https://shop.saar-store.workers.dev** (Worker `shop`), later the custom domain | The real site (visible to Google since 2026-12-04, D33) | storefront-prod |

## 3. Environment variables & secrets

| Variable | Public? | Local | Vercel (review) | Cloudflare (production) | CI |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | yes | `.env.local` | Project env var | build-time env | placeholder |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | `.env.local` | Project env var | build-time env | placeholder |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes (safe — RLS) | `.env.local` | Project env var | build-time env | placeholder |
| `NEXT_PUBLIC_SITE_INDEXABLE` | yes | `false` | **`false`** | **`true`** (since 2026-12-04, D33: `npm run deploy` default; GitHub var `PROD_SITE_INDEXABLE` must be `true` or unset) | `false` |
| `SUPABASE_SECRET_KEY` | **NO — server only** | `.env.local` + `.dev.vars` | env var marked *Sensitive* | **`wrangler secret put SUPABASE_SECRET_KEY`** | never needed |

Rules:
- `NEXT_PUBLIC_*` values are inlined into browser JavaScript at build time. Only put things there that anyone may see.
- The secret key is **only** read through `src/lib/env.server.ts`, which imports `server-only`, so any client import fails the build.
- `.env*` and `.dev.vars*` are git-ignored; only `*.example` files are committed.
- After each build, `scripts/check-client-bundle.mjs` scans the browser files for secret patterns and the real secret value, and blocks the build if it finds one.
- **Before launch:** rotate the secret key, because it was shared in chat during setup. See ROADMAP Phase 0.

## 4. CI/CD

### Today
```
git push origin main ──► GitHub Actions "CI" (.github/workflows/ci.yml)
                           1. gitleaks — full git history secret scan
                           2. npm ci → lint → typecheck
                           3. Cloudflare build (OpenNext) + client-bundle secret scan
                           4. npm audit (high+)
                     ──► Vercel auto-deploys the review site (owner-managed)
```
- Browser tests (`npm run test:e2e`) and database tests (`npx supabase test db --remote`) run **on the laptop**, not in CI (they need the database keys).
- If `npm audit` fails because of a newly published advisory in a tool's sub-dependency, pin the patched version under `overrides` in `package.json` (currently `ws`, `terser`) and re-run `npm audit --omit=dev --audit-level=high`.

### Automatic deploys (job `deploy` in `.github/workflows/ci.yml`)
```
git push origin main ──► CI checks 1–4 ──► all green? ──► deploy job: npm run deploy (build + scan + upload)
                                            any red  ──► STOP, nothing deploys
```
The job is **dormant until configured**: it logs "Deploy configuration not set yet" and skips. To switch it on, the owner adds the following as `avesh-h`:

1. **Cloudflare API token.** Cloudflare dashboard → *My Profile → API Tokens → Create Token* → template **"Edit Cloudflare Workers"** → Account: yours → Create. Copy the token; it's shown once.
2. **GitHub secrets.** Repo → *Settings → Secrets and variables → Actions → Secrets*:
   - `CLOUDFLARE_API_TOKEN`: the token from step 1
   - `CLOUDFLARE_ACCOUNT_ID`: the 32-character Account ID (Cloudflare dashboard → *Workers & Pages* sidebar, or `npx wrangler whoami`)
3. **GitHub variables.** Same page → *Variables* tab. These are public values, so they're variables, not secrets:
   - `NEXT_PUBLIC_SUPABASE_URL`: `https://latsolomvhxxcypazncm.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: the `sb_publishable_…` key
   - optional `PROD_SITE_URL` (defaults to `https://shop.saar-store.workers.dev`) and `PROD_SITE_INDEXABLE` (defaults to `false`)

The Worker secret `SUPABASE_SECRET_KEY` is set once with `wrangler secret put` and is **never** in CI. (So CI can't run `npm run images:backfill` — run it from the laptop before relying on auto-deploys.) Manual deploys still work any time with `npm run deploy` (needs `wrangler login`).

### Database migrations are NOT auto-deployed (on purpose)
A bad database change can lose data. Every migration follows this flow:
1. Write it: `npx supabase migration new <name>`, then write the SQL.
2. Dry run: `npx supabase db push --remote --dry-run`.
3. Apply: `npx supabase db push --remote`.
4. Test: `npx supabase test db --remote`, and check that public access is still denied (see `DEVELOPMENT.md`).

Until launch, the Supabase project is also the test database (D21). Before launch, a fresh project becomes production.

## 5. First Cloudflare deploy (runbook) — ✅ done 2026-12-01

1. 👤 `npx wrangler login`, run in the project folder; approve in the browser.
2. Create the incremental-cache KV namespace: `npx wrangler kv namespace create NEXT_INC_CACHE_KV` (done: id `c7a00f4e…`, bound in `wrangler.jsonc`). Use KV, not R2: R2 needs a payment method on file.
3. `npx wrangler secret put SUPABASE_SECRET_KEY`. Paste the key when prompted; it is stored encrypted.
4. `npm run images:backfill` (adds any missing 900 px photo files), then `npm run deploy`. This builds with the production public URL (`PROD_SITE_URL`, default `https://shop.saar-store.workers.dev`) and `noindex`, scans the bundle and uploads.
5. Smoke test the `*.workers.dev` URL:
   - storefront pages return 200
   - `/admin` redirects to the login page
   - the security headers are present
   - `robots.txt` disallows everything (`noindex`)
   - owner login works
6. Add the CI deploy job (§4) and the GitHub secrets.

## 6. Performance notes (measured 2026-12-01 from India)
- With a reused connection, as a browser makes after the first request, pages take **0.10–0.45 s** to the first byte. A new connection adds TLS setup.
- `*.workers.dev` traffic from the owner's ISP was served from **Singapore** (`cf-ray …-SIN`), while Cloudflare's main network served the same machine from **Mumbai** (`BOM`, ~0.1 s). Static files on workers.dev took 0.3–0.7 s on a fresh connection, so most first-visit latency is the route, not our code.
- `open-next.config.ts` enables **cache interception**, which serves cached pages without booting Next.js, and a **regional cache**, which keeps hot entries per data centre. The regional cache relies on the Cache API, which is **inactive on workers.dev**, so it only takes effect on a custom domain.
- **Expected improvement at launch:** custom domain on Cloudflare means Mumbai routing plus the active regional cache. Re-measure after connecting the domain.

## 7. Custom domain (Phase 5)
Every link Google sees (canonical tags, sitemap, structured data, share previews) is built from `NEXT_PUBLIC_SITE_URL`, so moving is small:
1. 👤 Buy the domain, add it to Cloudflare (nameservers) and attach it to the Worker `shop` as a Custom Domain.
2. Change the `PROD_SITE_URL` default in `package.json` (and the GitHub variable, if set) to `https://<domain>`, then `npm run deploy`.
3. Add a permanent (301) redirect from `shop.saar-store.workers.dev/*` to the same path on the new domain (small code change in the Worker; workers.dev can't use Cloudflare redirect rules). This carries most of Google's ranking across.
4. 👤 Google Search Console: add the new domain (Domain property via DNS), submit `https://<domain>/sitemap.xml`, then use **Settings → Change of address** on the old workers.dev property. Do the same in Bing Webmaster Tools.
- Configure Resend for password-reset emails from `no-reply@<domain>`.
