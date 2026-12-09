# AGENTS.md — start here

You are working on **Saar** (working name): an **inquiry-only, sell-anything catalogue website
for India** with an admin panel and built-in analytics. Visitors browse products and tap
**"Inquire on WhatsApp"**; there is **no cart, checkout or payment**. It is an experiment to learn
which categories and products people like, so analytics matter.

**Owner's top priorities, in order:** 1) **Security** (no secret ever reaches the browser or git)
· 2) **SEO** · 3) **Design** (Aesop-style premium minimalism, slow soft motion, mobile-first).
Budget is **₹0** (free tiers only).

## Read these, in this order
0. [`docs/HOW-IT-WORKS.md`](docs/HOW-IT-WORKS.md): the simple architecture and workflow guide written for the owner. Keep it simple, and update it if a workflow changes.
1. [`docs/ROADMAP.md`](docs/ROADMAP.md): **where we are**, what's next, and the checkboxes for every feature. Owner-only tasks are marked 👤.
2. [`docs/SPEC.md`](docs/SPEC.md): the product spec, the decisions log (D1–D35), data model, SEO, analytics and security requirements.
3. [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md): workflow, database migrations, code map, conventions and gotchas.
4. [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md): architecture, environments, secrets and CI/CD.

## Stack (one line)
Next.js 16.4 (App Router) on **Cloudflare Workers via OpenNext** · **Supabase** (Postgres + RLS, Auth, Storage) in **Mumbai** · Tailwind v4 · Zod · GitHub Actions. Vercel is used only for temporary visual review.

## Non-negotiable rules
- **Secrets.**
  - Never commit `.env*` or `.dev.vars*`, and never print secret values.
  - `SUPABASE_SECRET_KEY` is only read via `src/lib/env.server.ts` (`server-only`).
  - Only `NEXT_PUBLIC_*` values may reach the browser.
- **Authorization.**
  - Every admin page **and** server action calls `requireStaff("<capability>")` (`src/lib/auth/staff.ts`). Never rely on the layout or `proxy.ts` alone.
  - The secret-key client (`src/lib/supabase/admin.ts`) bypasses RLS: use it only after `requireStaff`. **One documented exception:** public inquiry saving in `src/lib/inquiries/create.ts` (validated input, product re-read from the public views, rate-limited, writes only inquiry/contact rows, returns only the reference). Don't add other public uses without the owner's OK.
- **Public data.**
  - Storefront code reads only the `storefront_*` database views.
  - Never expose `product_sourcing`, contacts, inquiries or staff data, or prices whose `price_mode` isn't `show`.
- **Database.**
  - Change the schema only through new migrations in `supabase/migrations/`. Always `supabase db push --remote --dry-run` first, then push, then `supabase test db --remote`.
  - Until launch, the Supabase project is **also the test database** (D21): test against it directly, use clearly named test data, and **delete it afterwards**. No local Docker copy.
  - New tables need explicit `anon`/`authenticated` grants plus RLS. The hosted project has auto-grants off.
- **Next.js 16 differs from your training data.** Read `node_modules/next/dist/docs/` before using an API (see the block below). `cacheComponents` is off (OpenNext limitation).
- **Git.**
  - Work in `/home/siddharth/aws-learning/ecomm` and commit **directly to `main`**: no branches, no PRs.
  - **Never commit, push or deploy without the owner's explicit OK.** Leave changes uncommitted so the owner can review them in the IDE, then ask.
  - Push via `git@github-personal:avesh-h/ecomm-site.git` as `avesh-h`.
  - Do not log out or replace the `gh` CLI login (it's the owner's work account).
- **Errors & messages (D31).**
  - Plain-form actions report results by redirecting with `withToast(path, code)` (`src/lib/toasts.ts`); `useActionState` forms show `FormError`/field errors and submit with `useSubmitKeepingValues` so typed values aren't wiped.
  - Always check `error` on every Supabase write; use `.select("id").maybeSingle()` to know a row really changed. Never turn a failed read into "empty"/"not found": throw, and the `error.tsx` pages take over.
  - Plain `<form action>` buttons use `<SubmitButton>` (locks while sending). Use `safeParse` in actions, never `parse` (it throws).
- **Keep docs true — after EVERY implementation** (owner's rule). Tick its box in `docs/ROADMAP.md` (and update "Where we are right now") in the same commit. Add a decision to `SPEC.md` when the owner decides something new.
- **Verify before claiming done.** Lint, typecheck, `npm run test:e2e` (browser tests), `npm run preview` for server code, pgTAP for database changes, and screenshots at desktop and phone sizes for UI.

## Talking to the owner
Explain things in plain, friendly language: the owner is a developer, but new to Cloudflare, Supabase and Clarity. Prefer small, verified steps. Ask before outward or irreversible actions (deploys, production database changes, deleting things).

---

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
