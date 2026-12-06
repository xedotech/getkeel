# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in Keel, please report it privately via GitHub Security Advisories on this repository rather than opening a public issue. Include reproduction steps, affected files or endpoints, and potential impact.

## Security Architecture & Hardening

### Public-Only GitHub Access
- Keel reads public GitHub repository metadata, root directory listings, README contents, and commit/release summaries.
- Optional `GITHUB_TOKEN` configuration is used solely to raise GitHub REST API rate limits; never expose `GITHUB_TOKEN` or other server secrets under `NEXT_PUBLIC_` variables.

### SSRF Protection (`src/lib/safe-url.ts`)
All server-side probes and outbound alert webhooks derived from repository metadata or user input are validated before every network request:
- **Allowed schemes:** Strictly `http:` and `https:`. Embedded URL credentials (`user:pass@host`) are rejected.
- **Hostname filtering:** Rejects `localhost`, `*.localhost`, `*.local`, `*.internal`, `*.arpa`, `metadata.google.internal`, IPv6 zone identifiers, and single-label hostnames.
- **IP & CIDR blocking (`isBlockedIp`):** Blocks loopback (`127.0.0.0/8`, `::1`), unspecified (`0.0.0.0/8`, `::`), private networks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `fc00::/7`), CGNAT (`100.64.0.0/10`), link-local / cloud metadata (`169.254.0.0/16`, `fe80::/10`), multicast (`224.0.0.0/4`, `ff00::/8`), reserved/benchmark ranges (`192.0.0.0/24`, `192.0.2.0/24`, `198.18.0.0/15`, `240.0.0.0/4`), and IPv4-mapped/compatible IPv6 addresses (`::ffff:0:0/96`, `::/96`) resolving to blocked IPv4 ranges.
- **DNS resolution check (`assertSafePublicUrl`):** Resolves hostnames with `dns.promises.lookup(host, { all: true })` and fails closed if lookup fails, returns zero records, or returns any blocked IP.
- **Redirect hardening:**
  - `probeHomepage` (`src/lib/github.ts`) and `probeCanary` (`src/lib/canary.ts`) disable automatic redirects (`redirect: "manual"`), bound redirect chains to 5 hops, and re-run `assertSafePublicUrl` on every `Location` target before fetching.
  - `postWatchWebhook` (`src/lib/watch-check.ts`) validates the webhook URL with `assertSafePublicUrl` right before sending and uses `redirect: "error"`.
  - `normalizeWebhookUrl` (`src/lib/watches.ts`) validates webhook URLs synchronously via `isValidPublicWebhookUrl` before storage.

### Host Header Sanitization (`src/lib/host.ts`)
- `getAppOrigin()` prefers `NEXT_PUBLIC_APP_URL` when configured.
- Request `x-forwarded-host` / `host` headers are validated with `sanitizeHostHeader` against `/^[a-z0-9.-]+(:\d{1,5})?$/i` (with dot/hyphen/port bounds checks), rejecting `@`, `/`, whitespace, CRLF, and scheme injection, and falling back to `DEFAULT_PUBLIC_ORIGIN` when invalid.
- `x-forwarded-proto` is strictly constrained to `http` or `https`.
