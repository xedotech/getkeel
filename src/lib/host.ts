import { headers } from "next/headers";
import { DEFAULT_PUBLIC_ORIGIN } from "./verdict";

/**
 * Public origin for badges, OG, and copy-verdict links.
 * Set NEXT_PUBLIC_APP_URL to https://getkeel.vercel.app in Vercel env.
 * Falls back to VERCEL_URL, then the request Host. DEFAULT_PUBLIC_ORIGIN is the documented production URL.
 */
export async function getAppOrigin(): Promise<string> {
  const fromEnv = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/$/, "");

  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") || h.get("host");
    if (host) {
      const proto = h.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
      return `${proto}://${host}`;
    }
  } catch {
    // headers() unavailable (build / tests)
  }

  const authUrl = process.env.AUTH_URL?.trim();
  if (authUrl) return authUrl.replace(/\/$/, "");

  const vercel = process.env.VERCEL_URL?.trim();
  if (vercel) {
    const host = vercel.replace(/^https?:\/\//, "").replace(/\/$/, "");
    return `https://${host}`;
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
