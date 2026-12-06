import { assertSafePublicUrl } from "./safe-url";

const UA = "KeelBot/1.0";
const API = "https://api.github.com";
const REVALIDATE = 300;
const HOMEPAGE_MAX_HOPS = 5;

export type GithubRepo = {
  name: string;
  full_name: string;
  description: string | null;
  homepage: string | null;
  html_url: string;
  stargazers_count: number;
  forks_count: number;
  subscribers_count?: number;
  watchers_count?: number;
  pushed_at: string;
  size: number;
  private: boolean;
  default_branch?: string;
};

export type GithubContent = {
  name: string;
  type: string;
  path: string;
};

export type GithubErrorKind = "not_found" | "private" | "rate_limit" | "error";

export class GithubApiError extends Error {
  status: number;
  kind: GithubErrorKind;
  constructor(status: number, kind: GithubErrorKind, message: string) {
    super(message);
    this.name = "GithubApiError";
    this.status = status;
    this.kind = kind;
  }
}

function authHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": UA,
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function classify(status: number, bodyText: string, remaining: string | null): GithubErrorKind {
  const text = bodyText.toLowerCase();
  if (status === 429) return "rate_limit";
  if (status === 403 || status === 401) {
    if (
      remaining === "0" ||
      text.includes("rate limit") ||
      text.includes("rate-limit") ||
      text.includes("secondary rate")
    ) {
      return "rate_limit";
    }
    if (text.includes("private") || text.includes("permission") || text.includes("resource not accessible")) {
      return "private";
    }
    return "private";
  }
  if (status === 404) return "not_found";
  return "error";
}

function humanMessage(kind: GithubErrorKind, status: number): string {
  if (kind === "rate_limit") {
    return "GitHub is rate-limiting Keel right now. Wait a few minutes, or set a GITHUB_TOKEN environment variable for higher limits. Keel never needs a token for public scans; it only raises the hourly cap.";
  }
  if (kind === "private") {
    return "This repository looks private. Keel only reads public GitHub data — no private repos.";
  }
  if (kind === "not_found") {
    return "We couldn't find that repository. It may be private, renamed, or it never existed.";
  }
  return `GitHub returned HTTP ${status}. Try again in a moment.`;
}

async function githubFetch(path: string): Promise<Response> {
  const url = path.startsWith("http") ? path : `${API}${path}`;
  const res = await fetch(url, {
    headers: authHeaders(),
    next: { revalidate: REVALIDATE },
  });
  return res;
}

async function readError(res: Response): Promise<never> {
  let bodyText = "";
  try {
    bodyText = await res.text();
  } catch {
    bodyText = "";
  }
  const remaining = res.headers.get("x-ratelimit-remaining");
  const kind = classify(res.status, bodyText, remaining);
  throw new GithubApiError(res.status, kind, humanMessage(kind, res.status));
}

export async function fetchRepo(owner: string, repo: string): Promise<GithubRepo> {
  const res = await githubFetch(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
  if (!res.ok) await readError(res);
  return (await res.json()) as GithubRepo;
}

export function parseLinkLastPage(link: string | null): number | null {
  if (!link) return null;
  const parts = link.split(",");
  for (const part of parts) {
    if (!/rel="last"/i.test(part)) continue;
    const m = part.match(/[?&]page=(\d+)/i);
    if (m) return Number(m[1]);
  }
  return null;
}

export function estimateCommitCount(
  returned: number,
  perPage: number,
  lastPage: number | null,
  repoSizeKb: number,
): number {
  if (lastPage != null && lastPage >= 0) return lastPage;
  if (returned < perPage) return returned;
  const sizeHeuristic = Math.max(returned, Math.floor(repoSizeKb / 8));
  return Math.min(returned * 4, sizeHeuristic);
}

export async function fetchCommitCount(owner: string, repo: string, repoSizeKb: number): Promise<number> {
  const perPage = 1;
  const path = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?per_page=${perPage}`;
  const res = await githubFetch(path);
  if (res.status === 409) return 0;
  if (res.status === 404) return 0;
  if (!res.ok) await readError(res);
  const last = parseLinkLastPage(res.headers.get("link"));
  let returned = 0;
  try {
    const data = (await res.json()) as unknown;
    if (Array.isArray(data)) returned = data.length;
  } catch {
    returned = 0;
  }
  return estimateCommitCount(returned, perPage, last, repoSizeKb);
}

export async function fetchRootContents(owner: string, repo: string): Promise<GithubContent[]> {
  const res = await githubFetch(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/`,
  );
  if (res.status === 404) return [];
  if (!res.ok) await readError(res);
  const data = (await res.json()) as unknown;
  if (!Array.isArray(data)) return [];
  return data as GithubContent[];
}

export async function fetchHasPublishedRelease(owner: string, repo: string): Promise<boolean> {
  const res = await githubFetch(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases?per_page=1`,
  );
  if (res.status === 404) return false;
  if (!res.ok) {
    if (res.status === 403 || res.status === 429) await readError(res);
    return false;
  }
  const data = (await res.json()) as unknown;
  return Array.isArray(data) && data.length > 0;
}

export async function fetchContributorCount(owner: string, repo: string): Promise<number | undefined> {
  const res = await githubFetch(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contributors?per_page=1&anon=false`,
  );
  if (!res.ok) return undefined;
  const last = parseLinkLastPage(res.headers.get("link"));
  if (last != null) return last;
  try {
    const data = (await res.json()) as unknown;
    if (Array.isArray(data)) return data.length;
  } catch {
    return undefined;
  }
  return undefined;
}

export async function probeHomepage(url: string): Promise<"ok" | "fail"> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    let current = url;
    for (let hop = 0; hop <= HOMEPAGE_MAX_HOPS; hop++) {
      const safeUrl = await assertSafePublicUrl(current);
      const res = await fetch(safeUrl.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: { "User-Agent": UA },
        cache: "no-store",
      });
      try {
        await res.body?.cancel();
      } catch {
        /* ignore */
      }
      if (res.status >= 200 && res.status < 300) {
        return "ok";
      }
      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location && hop < HOMEPAGE_MAX_HOPS) {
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

export async function fetchReadmeText(owner: string, repo: string): Promise<string | null> {
  const res = await githubFetch(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/readme`);
  if (!res.ok) return null;
  try {
    const data = (await res.json()) as { content?: unknown; encoding?: unknown };
    if (typeof data.content !== "string") return null;
    const compact = data.content.replace(/\s/g, "");
    return Buffer.from(compact, "base64").toString("utf8");
  } catch {
    return null;
  }
}

/** True if GitHub has a file at path. 404 is clean. Body is discarded — never log secrets. */
export async function pathExists(owner: string, repo: string, path: string): Promise<boolean> {
  const encoded = path
    .split("/")
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  const res = await githubFetch(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encoded}`,
  );
  if (res.status === 404 || !res.ok) {
    try {
      await res.arrayBuffer();
    } catch {
      /* ignore */
    }
    return false;
  }
  try {
    await res.arrayBuffer();
  } catch {
    /* ignore */
  }
  return true;
}
