export type RepoRef = { owner: string; repo: string };

const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;

export function parseRepoInput(raw: string): RepoRef | null {
  if (!raw) return null;
  let s = raw.trim();
  if (!s) return null;

  s = s.replace(/^git\+/, "");
  s = s.replace(/\/+$/, "");

  const ssh = s.match(/^git@github\.com:([^/]+)\/(.+)$/i);
  if (ssh) {
    return normalize(ssh[1], ssh[2]);
  }

  s = s.replace(/^https?:\/\//i, "");
  s = s.replace(/^www\./i, "");

  if (s.toLowerCase().startsWith("github.com/")) {
    s = s.slice("github.com/".length);
  }

  const cut = s.split(/[?#]/)[0];
  const parts = cut.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  return normalize(parts[0], parts[1]);
}

export function comparePath(a: RepoRef, b: RepoRef): string {
  return `/compare/${a.owner}/${a.repo}/${b.owner}/${b.repo}`;
}

function normalize(owner: string, repo: string): RepoRef | null {
  let r = repo.replace(/\.git$/i, "");
  try {
    owner = decodeURIComponent(owner);
    r = decodeURIComponent(r);
  } catch {
    return null;
  }
  if (!OWNER_RE.test(owner)) return null;
  if (!REPO_RE.test(r)) return null;
  if (r === "." || r === "..") return null;
  return { owner, repo: r };
}
