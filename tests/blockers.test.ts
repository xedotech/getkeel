import { expect, test } from "bun:test";
import {
  computeBlockers,
  findPublicSecretNames,
  launchFromBlockers,
  readmeLooksLikeFakeDemo,
} from "../src/lib/blockers";
import { keelGateWorkflowYaml } from "../src/lib/gate-action";

test("exact secret names match case-insensitively", () => {
  expect(findPublicSecretNames(["README.md", ".ENV", "src"])).toEqual([".ENV"]);
  expect(findPublicSecretNames([".env.local", "package.json"])).toEqual([".env.local"]);
  expect(findPublicSecretNames(["credentials.json"])).toEqual(["credentials.json"]);
  expect(findPublicSecretNames(["service-account.json"])).toEqual(["service-account.json"]);
  expect(findPublicSecretNames(["serviceAccount.json"])).toEqual(["serviceAccount.json"]);
  expect(findPublicSecretNames(["google-services.json"])).toEqual(["google-services.json"]);
  expect(findPublicSecretNames(["id_rsa", "id_rsa.pub"])).toEqual(["id_rsa", "id_rsa.pub"]);
  expect(findPublicSecretNames(["secrets.json", ".aws"])).toEqual(["secrets.json", ".aws"]);
  expect(findPublicSecretNames([".env.production", ".env.development", ".env.production.local"])).toEqual([
    ".env.production",
    ".env.development",
    ".env.production.local",
  ]);
});

test("secret extensions *.pem *.p12 *.key match case-insensitively", () => {
  expect(findPublicSecretNames(["cert.PEM", "push.p12", "tls.KEY"])).toEqual(["cert.PEM", "push.p12", "tls.KEY"]);
  expect(findPublicSecretNames(["readme.md", "src"])).toEqual([]);
});

test("dead hull when homepage is missing or probe is not ok", () => {
  const missing = computeBlockers({
    rootNames: ["README.md"],
    readme: "# hi",
    homepage: null,
    homepageProbe: "none",
  });
  expect(missing.map((b) => b.id)).toContain("dead-hull");
  expect(launchFromBlockers(missing)).toBe("no-go");

  const failed = computeBlockers({
    rootNames: [],
    readme: null,
    homepage: "https://example.com",
    homepageProbe: "fail",
  });
  expect(failed.map((b) => b.id)).toEqual(["dead-hull"]);

  const forge = computeBlockers({
    rootNames: [],
    readme: null,
    homepage: "https://github.com/foo/bar",
    homepageProbe: "none",
  });
  expect(forge.some((b) => b.id === "dead-hull")).toBe(true);
});

test("live homepage is not a dead hull", () => {
  const blockers = computeBlockers({
    rootNames: ["README.md", "package.json"],
    readme: "Live at https://example.com",
    homepage: "https://example.com",
    homepageProbe: "ok",
  });
  expect(blockers).toEqual([]);
  expect(launchFromBlockers(blockers)).toBe("go");
});

test("public secrets from root names and optional .env probe", () => {
  const fromRoot = computeBlockers({
    rootNames: [".env", "README.md"],
    readme: "ok",
    homepage: "https://example.com",
    homepageProbe: "ok",
  });
  expect(fromRoot).toHaveLength(1);
  expect(fromRoot[0].id).toBe("public-secrets");
  expect(fromRoot[0].detail).toContain(".env");
  expect(fromRoot[0].detail).not.toMatch(/API_KEY|SECRET=|BEGIN /);

  const fromProbe = computeBlockers({
    rootNames: ["README.md"],
    envFileExists: true,
    readme: "ok",
    homepage: "https://example.com",
    homepageProbe: "ok",
  });
  expect(fromProbe.map((b) => b.id)).toEqual(["public-secrets"]);
  expect(fromProbe[0].detail).toContain(".env");
});

test("fake demo only when README demo is localhost/coming soon AND homepage is missing or failed", () => {
  expect(readmeLooksLikeFakeDemo("Try it at localhost:3000")).toBe(true);
  expect(readmeLooksLikeFakeDemo("Open http://127.0.0.1:8080")).toBe(true);
  expect(readmeLooksLikeFakeDemo("Coming Soon")).toBe(true);
  expect(readmeLooksLikeFakeDemo("Shipped at https://example.com")).toBe(false);

  const fake = computeBlockers({
    rootNames: ["README.md"],
    readme: "Demo: http://localhost:3000 — coming soon",
    homepage: null,
    homepageProbe: "none",
  });
  expect(fake.map((b) => b.id)).toEqual(["dead-hull", "fake-demo"]);

  const live = computeBlockers({
    rootNames: ["README.md"],
    readme: "Also runs on localhost:3000",
    homepage: "https://example.com",
    homepageProbe: "ok",
  });
  expect(live.map((b) => b.id)).not.toContain("fake-demo");
  expect(live.map((b) => b.id)).not.toContain("dead-hull");
});

test("workflow yaml curls the gate origin and fails on no-go", () => {
  const yaml = keelGateWorkflowYaml("https://getkeel.vercel.app");
  expect(yaml).toContain("on: [push, pull_request]");
  expect(yaml).toContain("KEEL_ORIGIN: https://getkeel.vercel.app");
  expect(yaml).toContain("/api/gate?owner=");
  expect(yaml).toContain("${GITHUB_REPOSITORY");
  expect(yaml).toContain('if [ "$LAUNCH" != "go" ]');
});
