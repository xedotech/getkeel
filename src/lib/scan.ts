import { computeBlockers, launchFromBlockers, type Blocker, type Launch } from "./blockers";
import {
  fetchCommitCount,
  fetchContributorCount,
  fetchHasPublishedRelease,
  fetchReadmeText,
  fetchRepo,
  fetchRootContents,
  GithubApiError,
  pathExists,
  probeHomepage,
  type GithubErrorKind,
} from "./github";
import { isValidLiveHomepage, scoreRepo, type HomepageProbe, type ScoreResult } from "./score";
import { recordSounding } from "./soundings";

export type { Blocker, Launch };

export type ScanOk = {
  ok: true;
  owner: string;
  repo: string;
  fullName: string;
  description: string | null;
  homepage: string | null;
  htmlUrl: string;
  stars: number;
  forks: number;
  pushedAt: string;
  result: ScoreResult;
  blockers: Blocker[];
  launch: Launch;
};

export type ScanErr = {
  ok: false;
  status: number;
  kind: GithubErrorKind;
  message: string;
};

export type ScanOutcome = ScanOk | ScanErr;

export async function scanRepo(owner: string, repo: string): Promise<ScanOutcome> {
  try {
    const meta = await fetchRepo(owner, repo);
    if (meta.private) {
      return {
        ok: false,
        status: 403,
        kind: "private",
        message: "This repository looks private. Keel only reads public GitHub data — no private repos.",
      };
    }

    const [commitCount, contents, hasRelease, contributors] = await Promise.all([
      fetchCommitCount(owner, repo, meta.size ?? 0),
      fetchRootContents(owner, repo),
      fetchHasPublishedRelease(owner, repo),
      fetchContributorCount(owner, repo),
    ]);

    const rootNames = contents.map((c) => c.name);
    const homepage = meta.homepage ?? null;
    const hasEnvInRoot = rootNames.some((n) => n.toLowerCase() === ".env");

    const [homepageProbe, readme, envFileExists] = await Promise.all([
      isValidLiveHomepage(homepage)
        ? probeHomepage(homepage!.trim())
        : Promise.resolve("none" as HomepageProbe),
      fetchReadmeText(owner, repo),
      hasEnvInRoot ? Promise.resolve(true) : pathExists(owner, repo, ".env"),
    ]);

    const result = scoreRepo({
      homepage,
      homepageProbe,
      pushedAt: meta.pushed_at,
      commitCount,
      rootNames,
      stargazers: meta.stargazers_count ?? 0,
      forks: meta.forks_count ?? 0,
      contributors,
      hasPublishedRelease: hasRelease,
      description: meta.description,
    });

    const blockers = computeBlockers({
      rootNames,
      envFileExists,
      readme,
      homepage,
      homepageProbe,
    });
    const launch = launchFromBlockers(blockers);

    const ok: ScanOk = {
      ok: true,
      owner,
      repo: meta.name || repo,
      fullName: meta.full_name,
      description: meta.description,
      homepage,
      htmlUrl: meta.html_url,
      stars: meta.stargazers_count ?? 0,
      forks: meta.forks_count ?? 0,
      pushedAt: meta.pushed_at,
      result,
      blockers,
      launch,
    };

    void recordSounding({
      owner: ok.owner,
      repo: ok.repo,
      score: result.score,
      label: result.label,
    });

    return ok;
  } catch (err) {
    if (err instanceof GithubApiError) {
      return { ok: false, status: err.status, kind: err.kind, message: err.message };
    }
    return {
      ok: false,
      status: 500,
      kind: "error",
      message: "Keel hit an unexpected error talking to GitHub. Try again.",
    };
  }
}
