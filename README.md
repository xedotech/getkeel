# Keel

Know if the launch is still real.

Paste a GitHub repo. Score is 0-100 with labels Docked 80-100, Underway 50-79, Drifting 25-49, Vapor 0-24. P0 blockers (dead hull, public secrets, fake demo) fail the launch even if the score looks ok.

Public scan is free and stays free. Watch ($9/mo, 1 hull) and Fleet ($30/mo, 5 hulls) re-check a launched hull daily: launch gate, checkout canary, GitHub public-secret check, webhook if it goes NO-GO. Not an uptime ping farm. Card via Bachs (USD).

Not a chat. Public GitHub plus a homepage GET. No private repos. Sign in is GitHub via Auth.js v5.

## Local run

Node 20.9+. From this directory: `npm install` (or `bun install`), then `npm run dev` (or `bun run dev`). Production: `npm run build` then `npm run start`.

No database. Optional env vars — copy `.env.example` to `.env.local` (never commit `.env*` files).

Optional `GITHUB_TOKEN` on the server raises GitHub REST rate limits. Optional `NEXT_PUBLIC_APP_URL` sets the public origin for badges and the Action snippet (production: https://getkeel.vercel.app).

Auth.js (next-auth v5): `AUTH_SECRET`, `AUTH_URL`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`. Production `AUTH_URL=https://getkeel.vercel.app`.

Watch persist uses Vercel Blob (`BLOB_READ_WRITE_TOKEN`). Daily cron is `GET /api/cron/watches` with `Authorization: Bearer CRON_SECRET` (`0 7 * * *` in `vercel.json`).

## Scoring

Logic lives in `src/lib/score.ts`. P0 blockers live in `src/lib/blockers.ts` (pure) and run during scan.

## Launch gate

`GET /api/gate?owner=&repo=` returns `{ ok, launch, blockers, score, label, url }` with HTTP 200 on a successful scan (including no-go). Example workflow: `github-action/keel-gate.yml`.

## Routes

- / landing (public)
- /compare and /compare/aOwner/aRepo/bOwner/bRepo (public)
- /r/[owner]/[repo] report (public)
- /badge/[owner]/[repo] SVG badge (public)
- /login GitHub sign-in
- /account Watch dashboard (GitHub session)
- /checkout?products=… Bachs checkout
- /api/auth/* Auth.js
- /api/scan?owner=&repo= JSON
- /api/gate?owner=&repo= launch gate JSON
- /api/watches Watch CRUD (auth)
- /api/cron/watches daily Watch checks
- /method scoring + Watch + blockers explained

## Security

Outbound homepage probes, checkout canary probes, and watch alert webhooks enforce SSRF validation (`src/lib/safe-url.ts`), bounded manual redirects, and strict Host-header sanitization (`src/lib/host.ts`). See [SECURITY.md](./SECURITY.md) for details and vulnerability reporting.
