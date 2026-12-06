import { assertSafePublicUrl } from "./safe-url";

const UA = "KeelBot/1.0";
const TIMEOUT_MS = 8000;
const BODY_CAP = 80_000;
const AUTHJS_CONFIG_ERROR = "There is a problem with the server configuration";
const MAX_HOPS = 5;

export type CanaryResult = "ok" | "fail" | "skip";

export type CanaryClassifyInput = {
  status: number;
  location?: string | null;
  body?: string | null;
};

export function joinCheckoutUrl(homepage: string, checkoutPath: string): string {
  const base = homepage.trim();
  const rawPath = checkoutPath.trim() || "/checkout";
  const path = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  try {
    return new URL(path, base.endsWith("/") ? base : `${base}/`).toString();
  } catch {
    return `${base.replace(/\/$/, "")}${path}`;
  }
}

export function isAuthOrPayLocation(location: string | null | undefined, base?: string): boolean {
  if (!location || !location.trim()) return false;
  let url: URL;
  try {
    url = new URL(location, base || "https://placeholder.invalid");
  } catch {
    const lower = location.toLowerCase();
    return (
      lower.includes("github.com/login") ||
      lower.includes("checkout.bachs.io") ||
      /(^|[/.])creem\.io([/:?]|$)/.test(lower)
    );
  }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const path = url.pathname.toLowerCase();
  if (host === "github.com" && (path === "/login" || path.startsWith("/login/"))) return true;
  if (host === "checkout.bachs.io" || host.endsWith(".checkout.bachs.io")) return true;
  if (host === "creem.io" || host.endsWith(".creem.io")) return true;
  return false;
}

/**
 * Classify a single canary response.
 * ok: 2xx without Auth.js config error, or 3xx to GitHub login / Bachs / Creem checkout.
 * fail: 5xx, 404, Auth.js configuration page, other 4xx, 3xx that is not auth/pay.
 */
export function classifyCanary(input: CanaryClassifyInput): "ok" | "fail" {
  const status = input.status;
  const body = input.body ?? "";

  if (status >= 200 && status < 300) {
    if (body.includes(AUTHJS_CONFIG_ERROR)) return "fail";
    return "ok";
  }

  if (status >= 300 && status < 400) {
    return isAuthOrPayLocation(input.location) ? "ok" : "fail";
  }

  return "fail";
}

/** GET a URL with an 8s timeout and no cookie jar. Follows a few hops without storing cookies. */
export async function probeCanary(url: string): Promise<"ok" | "fail"> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    let current = url;
    for (let hop = 0; hop < MAX_HOPS; hop++) {
      const safeUrl = await assertSafePublicUrl(current);
      const res = await fetch(safeUrl.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": UA,
          Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
        },
        cache: "no-store",
      });
      const location = res.headers.get("location");
      let body = "";
      if (statusNeedsBody(res.status)) {
        try {
          body = (await res.text()).slice(0, BODY_CAP);
        } catch {
          body = "";
        }
      } else {
        try {
          await res.arrayBuffer();
        } catch {
          /* ignore */
        }
      }

      const classified = classifyCanary({ status: res.status, location, body });
      if (classified === "ok") return "ok";

      if (res.status >= 300 && res.status < 400 && location) {
        current = new URL(location, safeUrl).toString();
        continue;
      }
      return "fail";
    }
    return "fail";
  } catch {
    return "fail";
  } finally {
    clearTimeout(timer);
  }
}

function statusNeedsBody(status: number): boolean {
  return status >= 200 && status < 300;
}
