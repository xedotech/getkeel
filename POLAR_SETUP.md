# Polar setup for Keel

Merchant is Polar, not Stripe. Org **keel** (dashboard: https://polar.sh/dashboard/keel). Production site: https://getkeel.vercel.app.

Polar KYC is still required before Polar will charge cards. Checkout links can be wired before KYC; payments will not complete until Polar approves the org.

## Checkout

App route (server, uses `POLAR_ACCESS_TOKEN`):

```
GET /checkout?products=<polar-product-id>
```

Creates a Polar checkout session and 302s to Polar. Missing `products` returns 400.

If a GitHub session exists, checkout also sends `customerEmail` (session email) and `externalCustomerId` (GitHub user id, else login) so Polar can map the customer. `successUrl` is `{origin}/account?checkout=success`. Do not invent Polar customer ids — only pass fields that exist on `checkouts.create`.

The public Get Pro button uses, in order:

1. `NEXT_PUBLIC_POLAR_PRODUCT_ID` → `/checkout?products=<id>`
2. else `NEXT_PUBLIC_POLAR_CHECKOUT_URL` → that URL as-is
3. else empty → homepage stays on the Pro waitlist form

**Keel Pro** is live on Polar (Active, public):

- Product id: `d64453ec-b19e-4cd1-b2ee-4998d1555c94`
- Price: $9/mo USD subscription
- Dashboard: https://polar.sh/dashboard/keel/products/d64453ec-b19e-4cd1-b2ee-4998d1555c94

Set `NEXT_PUBLIC_POLAR_PRODUCT_ID` on Vercel production to that UUID so Get Pro hits `GET /checkout?products=d64453ec-b19e-4cd1-b2ee-4998d1555c94`. Polar KYC identity is still pending (payouts blocked); checkout may error until Polar approves the org. Do not invent other product ids.

## Webhook

Endpoint:

```
https://getkeel.vercel.app/api/webhook/polar
```

This URL is already registered on Polar (Raw, enabled). Do **not** create another endpoint — Polar would mint a new signing secret and break the existing `POLAR_WEBHOOK_SECRET` on Vercel.

Suggested events (the handler currently acknowledges these):

- `order.paid`
- `customer.state_changed`

Unsigned POSTs are rejected. On `order.paid` and `customer.state_changed` the handler persists a Pro entitlement keyed by Polar customer email and/or `externalId` (GitHub user id or login from checkout). Store is Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set (same pattern as the waitlist); otherwise it logs. No paid database.

## Env names (values live on Vercel / `.env`, never commit them)

Public (safe to expose in the browser):

- `NEXT_PUBLIC_POLAR_PRODUCT_ID`
- `NEXT_PUBLIC_POLAR_CHECKOUT_URL`
- `NEXT_PUBLIC_APP_URL`

Server-only (never `NEXT_PUBLIC_`):

- `POLAR_ACCESS_TOKEN`
- `POLAR_WEBHOOK_SECRET`
- `POLAR_SERVER` (`production` or `sandbox`)

Optional waitlist / entitlements: `WAITLIST_WEBHOOK`, `BLOB_READ_WRITE_TOKEN`. Optional GitHub API: `GITHUB_TOKEN`.

Auth.js (never `NEXT_PUBLIC_`): `AUTH_SECRET`, `AUTH_URL`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`. Production `AUTH_URL=https://getkeel.vercel.app`.

## Local vs production

Copy `.env.example` to `.env`. For local Get Pro, set `NEXT_PUBLIC_POLAR_PRODUCT_ID` to `d64453ec-b19e-4cd1-b2ee-4998d1555c94`. Production Polar server is `production`.
