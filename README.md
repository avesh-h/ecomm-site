# Storefront (working name)

Inquiry-first, sell-anything catalog for India. **Next.js 16** on **Cloudflare Workers** (via OpenNext) + **Supabase** (Mumbai).
Full product spec: [`docs/SPEC.md`](docs/SPEC.md).

## Local development

```bash
npm install                 # also enables the gitleaks pre-commit hook (.githooks/)
cp .env.example .env.local  # fill in values (see "Secrets" below)
cp .dev.vars.example .dev.vars
npm run dev                 # http://localhost:3000 — normal Next.js dev server
npm run preview             # build + run in the real Cloudflare runtime (workerd) → http://localhost:8787
```

| Script | What it does |
|---|---|
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm run cf:build` | OpenNext build for Cloudflare **+ scan browser bundle for leaked secrets** |
| `npm run preview` | `cf:build` then serve locally in workerd |
| `npm run deploy` | `cf:build` then deploy to Cloudflare |

## Secrets — the rules

| Variable | Where it lives | Visible to browsers? |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_INDEXABLE` | `.env.local` locally; build env in CI/Cloudflare | ✅ yes — safe by design (RLS) |
| `SUPABASE_SECRET_KEY` | `.env.local`/`.dev.vars` locally; **`npx wrangler secret put SUPABASE_SECRET_KEY`** in production | ❌ never |

Guards in place:
- `src/lib/env.server.ts` imports `server-only` → build fails if client code imports a secret.
- `src/lib/env.public.ts` rejects an `sb_secret_…` key placed in a public variable.
- `scripts/check-client-bundle.mjs` scans built browser files for secret patterns (runs in `cf:build` and CI).
- gitleaks runs on every commit (pre-commit hook, if installed) and on full history in CI.
- `.env*` and `.dev.vars*` are git-ignored (except the `*.example` files).

## One-time account setup (owner)

1. **Supabase** → new project, region **South Asia (Mumbai)**. Copy the *Publishable* and *Secret* keys (Project Settings → API Keys).
2. **Cloudflare** → free account → `npx wrangler login`.
3. ISR cache binding (R2 or KV) — see TODO in `wrangler.jsonc`.
4. `npx wrangler secret put SUPABASE_SECRET_KEY`, then `npm run deploy` → live on `*.workers.dev` (noindex until the real domain).
