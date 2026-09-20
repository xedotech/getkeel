import { expect, test } from "bun:test";
import { comparePath, parseRepoInput } from "../src/lib/parse-repo";
import { formatVerdict } from "../src/lib/verdict";

test("verdict is one or two sentences plus score and public URL", () => {
  const text = formatVerdict({
    owner: "facebook",
    repo: "react",
    score: 94,
    label: "Docked",
    origin: "https://getkeel.vercel.app",
  });
  expect(text).toContain("facebook/react is Docked (94/100).");
  expect(text).toContain("https://getkeel.vercel.app/r/facebook/react");
  expect(text).toContain("Looks launched");
});

test("verdict falls back to getkeel.vercel.app when origin is missing", () => {
  const text = formatVerdict({
    owner: "vercel",
    repo: "next.js",
    score: 12,
    label: "Vapor",
  });
  expect(text).toContain("vercel/next.js is Vapor (12/100).");
  expect(text).toContain("https://getkeel.vercel.app/r/vercel/next.js");
});

test("comparePath builds the side-by-side route", () => {
  const a = parseRepoInput("facebook/react");
  const b = parseRepoInput("https://github.com/vercel/next.js");
  expect(a && b && comparePath(a, b)).toBe("/compare/facebook/react/vercel/next.js");
});
