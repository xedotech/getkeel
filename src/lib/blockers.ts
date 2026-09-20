import { isValidLiveHomepage, type HomepageProbe } from "./score";

export type Blocker = {
  id: string;
  severity: "p0";
  title: string;
  detail: string;
};

export type Launch = "go" | "no-go";

export type BlockerInputs = {
  rootNames: string[];
  envFileExists?: boolean;
  readme: string | null;
  homepage: string | null | undefined;
  homepageProbe: HomepageProbe;
};

/** Exact root names that count as public secrets (matched case-insensitive). */
export const SECRET_ROOT_NAMES = [
  ".env",
  ".env.local",
  ".env.production",
  ".env.development",
  ".env.production.local",
  "credentials.json",
  "service-account.json",
  "serviceAccount.json",
  "google-services.json",
  "id_rsa",
  "id_rsa.pub",
  "secrets.json",
  ".aws",
] as const;

export const SECRET_EXTENSIONS = [".pem", ".p12", ".key"] as const;

const SECRET_NAME_SET = new Set(SECRET_ROOT_NAMES.map((n) => n.toLowerCase()));

export function findPublicSecretNames(rootNames: string[]): string[] {
  const hits: string[] = [];
  const seen = new Set<string>();
  for (const name of rootNames) {
    const lower = name.toLowerCase();
    const exact = SECRET_NAME_SET.has(lower);
    const byExt = SECRET_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!exact && !byExt) continue;
    if (seen.has(lower)) continue;
    seen.add(lower);
    hits.push(name);
  }
  return hits;
}

export function readmeLooksLikeFakeDemo(readme: string | null | undefined): boolean {
  if (!readme) return false;
  const text = readme.toLowerCase();
  return (
    text.includes("localhost:3000") ||
    text.includes("127.0.0.1") ||
    text.includes("coming soon")
  );
}

export function computeBlockers(input: BlockerInputs): Blocker[] {
  const blockers: Blocker[] = [];
  const validHome = isValidLiveHomepage(input.homepage);
  const live = validHome && input.homepageProbe === "ok";

  if (!live) {
    const raw = input.homepage?.trim() ?? "";
    let detail: string;
    if (!raw) {
      detail = "No homepage URL on the repository. A launch needs a live hull.";
    } else if (!validHome) {
      detail = `Homepage "${raw}" is not a real live site (missing, not http(s), or a forge/social host).`;
    } else {
      detail = `Homepage ${raw} did not return 2xx. Don't tweet a dead site.`;
    }
    blockers.push({
      id: "dead-hull",
      severity: "p0",
      title: "Dead hull",
      detail,
    });
  }

  const secretNames = findPublicSecretNames(input.rootNames);
  if (input.envFileExists && !secretNames.some((n) => n.toLowerCase() === ".env")) {
    secretNames.push(".env");
  }
  if (secretNames.length > 0) {
    blockers.push({
      id: "public-secrets",
      severity: "p0",
      title: "Public secrets",
      detail: `Public tree contains ${secretNames.join(", ")}. Don't ship a leaked .env.`,
    });
  }

  if (!live && readmeLooksLikeFakeDemo(input.readme)) {
    blockers.push({
      id: "fake-demo",
      severity: "p0",
      title: "Fake demo",
      detail:
        "README treats localhost:3000, 127.0.0.1, or “coming soon” as the demo, and the homepage is missing or dead.",
    });
  }

  return blockers;
}

export function launchFromBlockers(blockers: Blocker[]): Launch {
  return blockers.length > 0 ? "no-go" : "go";
}
