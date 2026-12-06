import { headers } from "next/headers";
import { DEFAULT_PUBLIC_ORIGIN } from "./verdict";

export type HeaderGetter = {
  get(name: string): string | null;
};

const HOST_HEADER_RE = /^[a-z0-9.-]+(:\d{1,5})?$/i;

/**
 * Validates a Host / X-Forwarded-Host value against a strict hostname[:port] pattern,
 * rejecting credentials, paths, whitespace, CRLF, and scheme injection.
 */
export function sanitizeHostHeader(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || !HOST_HEADER_RE.test(trimmed)) return null;

  const colonIdx = trimmed.indexOf(":");
  const hostname = colonIdx === -1 ? trimmed : trimmed.slice(0, colonIdx);
  const portStr = colonIdx === -1 ? null : trimmed.slice(colonIdx + 1);

  if (
    !hostname ||
    hostname.startsWith(".") ||
    hostname.endsWith(".") ||
    hostname.includes("..") ||
    hostname.startsWith("-") ||
    hostname.endsWith("-")
  ) {
    return null;
  }

  if (portStr !== null) {
    const port = Number(portStr);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return null;
    }
  }

  return trimmed.toLowerCase();
}

/**
 * Resolves a sanitized origin from forwarded/host request headers,
 * falling back to DEFAULT_PUBLIC_ORIGIN if the host header is invalid.
 */
export function resolveOriginFromHeaders(h: HeaderGetter): string | null {
  const rawHost = h.get("x-forwarded-host") || h.get("host");
  if (!rawHost) return null;

  const safeHost = sanitizeHostHeader(rawHost);
  if (!safeHost) return DEFAULT_PUBLIC_ORIGIN;

  const rawProto = h.get("x-forwarded-proto")?.trim().toLowerCase();
  const isLocal = safeHost === "localhost" || safeHost.startsWith("localhost:");
  const proto =
    rawProto === "http" ? "http" : rawProto === "https" ? "https" : isLocal ? "http" : "https";

  return `${proto}://${safeHost}`;
}

/**
 * Public origin for badges, OG, and copy-verdict links.
 * Set NEXT_PUBLIC_APP_URL to https://getkeel.vercel.app in Vercel env.
 * Falls back to sanitized request Host, AUTH_URL, VERCEL_URL, then DEFAULT_PUBLIC_ORIGIN.
 */
export async function getAppOrigin(headerStore?: HeaderGetter): Promise<string> {
  const fromEnv = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/$/, "");

  try {
    const h = headerStore ?? (await headers());
    const fromHeaders = resolveOriginFromHeaders(h);
    if (fromHeaders) return fromHeaders;
  } catch {
    // headers() unavailable (build / tests)
  }

  const authUrl = process.env.AUTH_URL?.trim();
  if (authUrl) return authUrl.replace(/\/$/, "");

  const vercel = process.env.VERCEL_URL?.trim();
  if (vercel) {
    const candidate = vercel.replace(/^https?:\/\//, "").replace(/\/$/, "");
    const safeHost = sanitizeHostHeader(candidate);
    if (safeHost) return `https://${safeHost}`;
  }
  return DEFAULT_PUBLIC_ORIGIN;
}

export function badgeSnippet(
  origin: string | null,
  owner: string,
  repo: string,
): { badge: string; report: string; markdown: string } {
  const base = (origin ?? "").trim().replace(/\/$/, "") || DEFAULT_PUBLIC_ORIGIN;
  const badgePath = `/badge/${owner}/${repo}`;
  const reportPath = `/r/${owner}/${repo}`;
  return {
    badge: `${base}${badgePath}`,
    report: `${base}${reportPath}`,
    markdown: `[![Keel](${base}${badgePath})](${base}${reportPath})`,
  };
}
