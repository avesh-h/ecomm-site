# Saar — inquiry-first catalogue (working name)

A premium, minimal, **sell-anything catalogue website for India**.

- Visitors browse and tap **"Inquire on WhatsApp"**. There is no cart and no checkout.
- An **admin panel** controls the whole catalogue.
- **Built-in analytics** show what people actually like.

**Stack:** Next.js 16 on Cloudflare Workers (OpenNext) and Supabase (Mumbai). Budget: ₹0.

**Status:** Phase 2 (admin panel) is in progress; the storefront shows real data from Supabase. → See **[docs/ROADMAP.md](docs/ROADMAP.md)**.

## Documentation
| Doc | What's inside |
|---|---|
| **[docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md)** | **Start here:** simple architecture diagram + daily and database workflows |
| [docs/ROADMAP.md](docs/ROADMAP.md) | **Progress, with checkboxes**, the current focus, and owner to-dos |
| [docs/SPEC.md](docs/SPEC.md) | Product spec, decisions log, data model, SEO/analytics/security requirements |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Daily workflow, database migrations, code map, conventions |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Architecture diagram, environments, secrets, CI/CD, Cloudflare runbook |
| [AGENTS.md](AGENTS.md) | Entry point and rules for AI coding agents |

## Quick start
```bash
npm install                     # also enables the gitleaks pre-commit hook
cp .env.example .env.local      # fill in the Supabase URL and keys (never commit this file)
cp .dev.vars.example .dev.vars  # for the local Cloudflare runtime
npm run dev                     # http://localhost:3000   (admin: /admin/login)
npm run preview                 # build + run in the real Cloudflare runtime → http://localhost:8787
```

## Secrets
Only `NEXT_PUBLIC_*` values may reach the browser. `SUPABASE_SECRET_KEY` is server-only:
- locally it lives in `.env.local` / `.dev.vars` (both git-ignored)
- in production it's set with `npx wrangler secret put SUPABASE_SECRET_KEY`

See [docs/DEPLOYMENT.md §3](docs/DEPLOYMENT.md#3-environment-variables--secrets).
