import { expect, test } from "bun:test";
import { parseRepoInput } from "../src/lib/parse-repo";

test("parses owner/repo and github URLs", () => {
  expect(parseRepoInput("facebook/react")).toEqual({ owner: "facebook", repo: "react" });
  expect(parseRepoInput("vercel/next.js")).toEqual({ owner: "vercel", repo: "next.js" });
  expect(parseRepoInput("github.com/xedotech/stackpilot-audit")).toEqual({
    owner: "xedotech",
    repo: "stackpilot-audit",
  });
  expect(parseRepoInput("https://github.com/facebook/react")).toEqual({
    owner: "facebook",
    repo: "react",
  });
  expect(parseRepoInput("https://github.com/facebook/react.git")).toEqual({
    owner: "facebook",
    repo: "react",
  });
  expect(parseRepoInput("git@github.com:facebook/react.git")).toEqual({
    owner: "facebook",
    repo: "react",
  });
  expect(parseRepoInput("not a repo")).toBeNull();
});
