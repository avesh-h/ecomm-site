# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

The project rules, reading order and owner preferences are in `AGENTS.md` (imported above). This
file adds the commands and the cross-file architecture you need before touching code. The full
code map and conventions are in `docs/DEVELOPMENT.md`.

## Commands

```bash
npm run dev                 # Next.js dev server → http://localhost:3000 (admin: /admin/login)
npm run lint                # ESLint
npm run typecheck           # next typegen + tsc --noEmit (stale route types? rm -rf .next/dev/types .next/types)
npm run cf:build            # OpenNext Cloudflare build + scan of the client bundle for secrets
npm run cf:kv-cleanup       # delete old page-cache copies from Cloudflare KV (also runs after `npm run deploy`; max 900 per run)
npm run preview             # cf:build, then the real workerd runtime → http://localhost:8787 (use for server/admin/proxy changes)

npm run test:e2e                                   # all Playwright tests (reuses your running `next dev`, else starts one on :3100)
npx playwright test tests/e2e/staff.spec.ts        # one file
npx playwright test -g "reset password"            # tests whose title matches
E2E_BASE_URL=http://localhost:8787 npm run test:e2e  # against `npm run preview`
npm run test:e2e:cleanup                           # remove leftover TEST data after an interrupted run

npx supabase db push --remote --dry-run   # always preview a migration first
npx supabase db push --remote             # then apply (CLI is linked to the hosted project)
npx supabase test db --remote             # pgTAP tests in supabase/tests/database (rolled back)
```

- Local env lives in `.env.local` (Next, Playwright, scripts) and `.dev.vars` (workerd preview). Copy them from the `.example` files.
- The e2e tests and pgTAP both run against the **hosted** Supabase project (D21). Tests run one at a time (`workers: 1`) because they share that database. Supabase allows 30 sign-ins per 5 minutes per IP, so repeated auth tests can hit `429`.
- CI (`.github/workflows/ci.yml`) runs gitleaks, then lint, typecheck, `cf:build` and `npm audit` with placeholder env. It deploys to Cloudflare only when the deploy secrets exist. It does **not** run the e2e tests.

## Architecture (the big picture)

**Two halves with opposite rendering models.**
- `src/app/(store)/` is the public storefront. It's static/ISR (`revalidate = 60`), and admin saves refresh it on demand via `src/lib/admin/revalidate.ts`.
- `src/app/admin/` is always dynamic. `src/proxy.ts` (the Next 16 replacement for middleware) is matched **only** on `/admin/:path*`. It adds a per-request nonce CSP and `noindex`, and refreshes the Supabase session. Cached storefront pages never pass through it. Storefront security headers come from `src/lib/security/headers.ts` instead.

**Four Supabase clients. Which one you use decides what data is reachable:**

| Client (`src/lib/supabase/`) | Key / session | Used by |
|---|---|---|
| `public.ts` | publishable key, no cookies | storefront data layer (`src/lib/catalog/`); reads only the `storefront_*` views |
| `server.ts` | publishable key + user cookies (RLS applies) | admin pages and actions by default |
| `browser.ts` | publishable key | client components |
| `admin.ts` | **secret key, bypasses RLS** | only after `requireStaff`, plus the single public exception `src/lib/inquiries/create.ts` |

The `storefront_*` views already null out hidden prices and leave out private tables (sourcing, contacts, inquiries, staff). That's why public code must never query base tables.

**Authorization is enforced twice, and the two must stay in sync.**
- `src/lib/auth/roles.ts` maps roles to capabilities. The admin sidebar and `requireStaff(capability)` (`src/lib/auth/staff.ts`) both use it.
- `requireStaff` verifies the JWT (`getClaims`) and reads the staff row with the user's own session. It redirects to `/admin/login`, `/admin/no-access` or the forced password change page.
- The same rules exist again as RLS policies in `supabase/migrations/`. A role or capability change needs both edits plus pgTAP tests.

**Env split.**
- `src/lib/env.public.ts` holds the Zod-validated `NEXT_PUBLIC_*` values.
- `src/lib/env.server.ts` (`server-only`) is the only place `SUPABASE_SECRET_KEY` is read.
- `scripts/check-client-bundle.mjs` runs after every Cloudflare build and fails it if a secret appears in the client bundle.
- `NEXT_PUBLIC_*` values are inlined at build time, so `npm run deploy` injects the production site URL and indexable flag into the build.

**Images.**
- The browser resizes uploads to 4:5 WebP at 600/900/1200 px (`src/lib/images/resize.ts`).
- A server action checks the bytes and uploads them with the user's session (`upload.ts`, Storage RLS).
- The database stores only a base name. `storage.ts` and `loader.ts` (a custom `next/image` loader) build the URLs.
- Adding a size means changing several files at once (see "New photo size?" in `docs/DEVELOPMENT.md`).

**Inquiries (the core feature, no cart).**
- The product page opens `inquiry-sheet.tsx`, which calls the public server action `inquiry-actions.ts`, which calls `createInquiry` (Zod, `src/lib/text.ts` cleaning, rate limits).
- `createInquiry` saves contact and inquiry rows and returns a `wa.me` link to the number chosen by `src/lib/inquiry-routing.ts` (product, then its categories, then the site default).
- Spam limits exist in both `createInquiry` and the `inquiries_spam_guard` database trigger.

**User feedback pattern (D31).**
- Plain `<form action>` server actions redirect with `withToast(path, code)`. The codes live in `src/lib/toasts.ts`, and `src/components/toaster.tsx` shows the message.
- `useActionState` forms return `FormState` errors instead, and submit with `useSubmitKeepingValues` so typed values aren't wiped.
- A failed read throws, and the route's `error.tsx` takes over.
