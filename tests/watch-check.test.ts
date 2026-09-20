import { expect, test } from "bun:test";
import { shouldAlert } from "../src/lib/watch-check";

test("alerts on launch flip to no-go, canary fail, or score drop of 10+", () => {
  expect(
    shouldAlert({ lastLaunch: "go", lastScore: 80 }, { lastLaunch: "no-go", lastScore: 80, lastCanary: "ok" }),
  ).toEqual({ alert: true, reasons: ["launch-no-go"] });

  expect(
    shouldAlert({ lastLaunch: "go", lastScore: 80 }, { lastLaunch: "go", lastScore: 80, lastCanary: "fail" }),
  ).toEqual({ alert: true, reasons: ["canary-fail"] });

  expect(
    shouldAlert({ lastLaunch: "go", lastScore: 90 }, { lastLaunch: "go", lastScore: 80, lastCanary: "ok" }),
  ).toEqual({ alert: true, reasons: ["score-drop"] });

  expect(
    shouldAlert({ lastLaunch: "go", lastScore: 90 }, { lastLaunch: "go", lastScore: 81, lastCanary: "ok" }),
  ).toEqual({ alert: false, reasons: [] });

  expect(
    shouldAlert({ lastLaunch: null, lastScore: null }, { lastLaunch: "no-go", lastScore: 40, lastCanary: "skip" }),
  ).toEqual({ alert: false, reasons: [] });
});
