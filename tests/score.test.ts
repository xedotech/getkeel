import { expect, test } from "bun:test";
import { isValidLiveHomepage, labelForScore, scoreRepo } from "../src/lib/score";

test("labels match the published bands", () => {
  expect(labelForScore(100)).toBe("Docked");
  expect(labelForScore(80)).toBe("Docked");
  expect(labelForScore(79)).toBe("Underway");
  expect(labelForScore(50)).toBe("Underway");
  expect(labelForScore(49)).toBe("Drifting");
  expect(labelForScore(25)).toBe("Drifting");
  expect(labelForScore(24)).toBe("Vapor");
  expect(labelForScore(0)).toBe("Vapor");
});

test("homepage must be http(s) and not a forge or social host", () => {
  expect(isValidLiveHomepage(null)).toBe(false);
  expect(isValidLiveHomepage("")).toBe(false);
  expect(isValidLiveHomepage("https://github.com/foo/bar")).toBe(false);
  expect(isValidLiveHomepage("https://gist.github.com/x")).toBe(false);
  expect(isValidLiveHomepage("https://gitlab.com/x/y")).toBe(false);
  expect(isValidLiveHomepage("https://notion.so/page")).toBe(false);
  expect(isValidLiveHomepage("https://twitter.com/x")).toBe(false);
  expect(isValidLiveHomepage("https://x.com/x")).toBe(false);
  expect(isValidLiveHomepage("ftp://example.com")).toBe(false);
  expect(isValidLiveHomepage("https://example.com")).toBe(true);
});

test("a fully shipped repo scores Docked 100", () => {
  const r = scoreRepo({
    homepage: "https://example.com",
    homepageProbe: "ok",
    pushedAt: new Date("2026-08-20T00:00:00Z").toISOString(),
    commitCount: 25,
    rootNames: ["vercel.json", "README.md", "package.json", "src", "CHANGELOG.md"],
    stargazers: 10,
    forks: 3,
    hasPublishedRelease: true,
    description: "A real product that ships to production users every week.",
    now: new Date("2026-08-27T00:00:00Z"),
  });
  expect(r.score).toBe(100);
  expect(r.label).toBe("Docked");
  expect(r.factors).toHaveLength(6);
});

test("empty ghost repo is Vapor", () => {
  const r = scoreRepo({
    homepage: null,
    homepageProbe: "none",
    pushedAt: "2024-01-01T00:00:00Z",
    commitCount: 1,
    rootNames: ["README.md"],
    stargazers: 0,
    forks: 0,
    hasPublishedRelease: false,
    description: "wip",
    now: new Date("2026-08-27T00:00:00Z"),
  });
  expect(r.score).toBe(0);
  expect(r.label).toBe("Vapor");
});

test("homepage set but dead still awards hull 10", () => {
  const r = scoreRepo({
    homepage: "https://this-should-fail.example",
    homepageProbe: "fail",
    pushedAt: "2024-01-01T00:00:00Z",
    commitCount: 0,
    rootNames: [],
    stargazers: 0,
    forks: 0,
    hasPublishedRelease: false,
    description: "",
    now: new Date("2026-08-27T00:00:00Z"),
  });
  const hull = r.factors.find((f) => f.id === "hull");
  expect(hull?.points).toBe(10);
});
