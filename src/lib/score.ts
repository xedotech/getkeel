export type Label = "Docked" | "Underway" | "Drifting" | "Vapor";

export type HomepageProbe = "ok" | "fail" | "none";

export type Factor = {
  id: "hull" | "sea" | "depth" | "rigging" | "crew" | "logbook";
  points: number;
  max: number;
  evidence: string;
  why: string;
};

export type ScoreResult = {
  score: number;
  label: Label;
  factors: Factor[];
};

export type ScoreInputs = {
  homepage: string | null | undefined;
  homepageProbe: HomepageProbe;
  pushedAt: string | null | undefined;
  commitCount: number;
  rootNames: string[];
  stargazers: number;
  forks: number;
  contributors?: number;
  hasPublishedRelease: boolean;
  description: string | null | undefined;
  now?: Date;
};

export const DEPLOY_MARKERS = [
  "vercel.json",
  "netlify.toml",
  "fly.toml",
  "dockerfile",
  "docker-compose.yml",
  "wrangler.toml",
  "railway.toml",
  "render.yaml",
  "app.json",
] as const;

export const BLOCKED_HOMEPAGE_HOSTS = new Set([
  "github.com",
  "www.github.com",
  "gist.github.com",
  "www.gist.github.com",
  "gitlab.com",
  "www.gitlab.com",
  "notion.so",
  "www.notion.so",
  "twitter.com",
  "www.twitter.com",
  "x.com",
  "www.x.com",
]);

const MS_DAY = 86_400_000;

export function labelForScore(score: number): Label {
  if (score >= 80) return "Docked";
  if (score >= 50) return "Underway";
  if (score >= 25) return "Drifting";
  return "Vapor";
}

export function isValidLiveHomepage(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) return false;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  const host = url.hostname.replace(/\.$/, "").toLowerCase();
  if (!host) return false;
  if (BLOCKED_HOMEPAGE_HOSTS.has(host)) return false;
  return true;
}

function daysSince(iso: string, now: Date): number | null {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return (now.getTime() - t) / MS_DAY;
}

function hasChangelog(rootNames: string[]): boolean {
  return rootNames.some((n) => n.toLowerCase() === "changelog.md");
}

function deployMarkersFound(rootNames: string[]): string[] {
  const set = new Set(rootNames.map((n) => n.toLowerCase()));
  return DEPLOY_MARKERS.filter((m) => set.has(m));
}

function nonGithubRootCount(rootNames: string[]): number {
  return rootNames.filter((n) => n.toLowerCase() !== ".github").length;
}

export function scoreRepo(input: ScoreInputs): ScoreResult {
  const now = input.now ?? new Date();
  const factors: Factor[] = [];

  // Live hull — max 30
  const validHome = isValidLiveHomepage(input.homepage);
  if (!validHome) {
    factors.push({
      id: "hull",
      points: 0,
      max: 30,
      evidence: input.homepage?.trim()
        ? `Homepage "${input.homepage.trim()}" is missing, not http(s), or points at a forge/social host.`
        : "No homepage URL set on the repository.",
      why: "A live product needs a real site that is not GitHub, GitLab, Notion, or Twitter/X.",
    });
  } else if (input.homepageProbe === "ok") {
    factors.push({
      id: "hull",
      points: 30,
      max: 30,
      evidence: `Homepage ${input.homepage!.trim()} responded 2xx.`,
      why: "A reachable public site is the strongest signal the project is actually shipped.",
    });
  } else {
    factors.push({
      id: "hull",
      points: 10,
      max: 30,
      evidence: `Homepage ${input.homepage!.trim()} is set but did not return 2xx within 8s.`,
      why: "A homepage field without a live response is a claim, not a launch.",
    });
  }

  // Recent sea — max 20
  const ageDays = input.pushedAt ? daysSince(input.pushedAt, now) : null;
  if (ageDays === null) {
    factors.push({
      id: "sea",
      points: 0,
      max: 20,
      evidence: "No valid pushed_at timestamp.",
      why: "Recent pushes show the hull is still being worked, not abandoned.",
    });
  } else if (ageDays <= 14) {
    factors.push({
      id: "sea",
      points: 20,
      max: 20,
      evidence: `Last push ${ageDays.toFixed(1)} days ago (${input.pushedAt}).`,
      why: "Activity within 14 days scores full points for recent sea.",
    });
  } else if (ageDays <= 45) {
    factors.push({
      id: "sea",
      points: 10,
      max: 20,
      evidence: `Last push ${ageDays.toFixed(1)} days ago (${input.pushedAt}).`,
      why: "Pushes 15–45 days ago count as cooling, not cold.",
    });
  } else {
    factors.push({
      id: "sea",
      points: 0,
      max: 20,
      evidence: `Last push ${ageDays.toFixed(1)} days ago (${input.pushedAt}).`,
      why: "Nothing pushed in 45+ days looks abandoned.",
    });
  }

  // Depth — max 15
  const commits = Math.max(0, Math.floor(input.commitCount));
  let depthPoints = 0;
  if (commits >= 20) depthPoints = 15;
  else if (commits >= 5) depthPoints = 8;
  else if (commits >= 2) depthPoints = 3;
  factors.push({
    id: "depth",
    points: depthPoints,
    max: 15,
    evidence: `${commits} commit${commits === 1 ? "" : "s"} counted.`,
    why: "A handful of commits is a sketch. Depth starts to look like a real log around 20.",
  });

  // Rigging — max 15
  const markers = deployMarkersFound(input.rootNames);
  const riggingPoints = markers.length > 0 ? 15 : 0;
  factors.push({
    id: "rigging",
    points: riggingPoints,
    max: 15,
    evidence:
      markers.length > 0
        ? `Found deploy config: ${markers.join(", ")}.`
        : "No vercel.json, netlify.toml, fly.toml, Dockerfile, docker-compose.yml, wrangler.toml, railway.toml, render.yaml, or app.json at repo root.",
    why: "Deploy manifests are how a repo gets tied to a real host.",
  });

  // Crew — max 10
  const stars = Math.max(0, input.stargazers);
  const forks = Math.max(0, input.forks);
  const contributors = input.contributors ?? 0;
  const crewOk = stars >= 5 || forks >= 2 || contributors >= 2;
  factors.push({
    id: "crew",
    points: crewOk ? 10 : 0,
    max: 10,
    evidence: `${stars} stars, ${forks} forks${
      input.contributors != null ? `, ${contributors} contributors` : ""
    }. Watchers are ignored.`,
    why: "Crew needs stars ≥ 5, forks ≥ 2, or at least two contributors. Watchers do not count.",
  });

  // Logbook — max 10
  const desc = (input.description ?? "").trim();
  const otherFiles = nonGithubRootCount(input.rootNames);
  const changelog = hasChangelog(input.rootNames);
  const described = desc.length > 40 && otherFiles > 3;
  const logbookOk = input.hasPublishedRelease || changelog || described;
  let logEvidence: string;
  if (input.hasPublishedRelease) logEvidence = "Has a published GitHub release.";
  else if (changelog) logEvidence = "CHANGELOG.md present at repo root.";
  else if (described)
    logEvidence = `Description is ${desc.length} chars and root has ${otherFiles} entries besides .github.`;
  else
    logEvidence = `No published release, no CHANGELOG.md, description length ${desc.length} (need > 40) and ${otherFiles} non-.github root entries (need > 3).`;
  factors.push({
    id: "logbook",
    points: logbookOk ? 10 : 0,
    max: 10,
    evidence: logEvidence,
    why: "A release, a changelog, or a real description plus a populated root means someone kept a log.",
  });

  const score = factors.reduce((sum, f) => sum + f.points, 0);
  return { score, label: labelForScore(score), factors };
}
