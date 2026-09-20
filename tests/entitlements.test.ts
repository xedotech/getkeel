import { expect, test } from "bun:test";
import {
  normalizePlan,
  pickEntitlement,
  planFromGrantMetadata,
  resolvePlan,
} from "../src/lib/entitlements";

test("resolvePlan keeps existing or defaults watch when pro and plan omitted", () => {
  expect(resolvePlan({ pro: true })).toBe("watch");
  expect(resolvePlan({ pro: true, existing: "fleet" })).toBe("fleet");
  expect(resolvePlan({ pro: true, existing: "watch" })).toBe("watch");
  expect(resolvePlan({ pro: false })).toBe("none");
  expect(resolvePlan({ pro: false, existing: "fleet" })).toBe("none");
  expect(resolvePlan({ pro: true, plan: "fleet" })).toBe("fleet");
  expect(resolvePlan({ pro: false, plan: "none" })).toBe("none");
});

test("planFromGrantMetadata maps fleet product or metadata.plan", () => {
  expect(
    planFromGrantMetadata({
      metadataPlan: "fleet",
      fleetProductId: "prod_fleet",
    }),
  ).toBe("fleet");
  expect(
    planFromGrantMetadata({
      productId: "prod_fleet",
      fleetProductId: "prod_fleet",
      watchProductId: "prod_watch",
    }),
  ).toBe("fleet");
  expect(
    planFromGrantMetadata({
      productId: "prod_watch",
      fleetProductId: "prod_fleet",
      watchProductId: "prod_watch",
    }),
  ).toBe("watch");
  expect(
    planFromGrantMetadata({
      productId: "prod_unknown",
      fleetProductId: "prod_fleet",
    }),
  ).toBe("watch");
  expect(planFromGrantMetadata({})).toBeUndefined();
});

test("normalizePlan and pickEntitlement prefer fleet", () => {
  expect(normalizePlan(undefined, true)).toBe("watch");
  expect(normalizePlan(undefined, false)).toBe("none");
  expect(normalizePlan("fleet", false)).toBe("fleet");
  expect(
    pickEntitlement([
      { plan: "watch", pro: true },
      { plan: "fleet", pro: true },
    ]),
  ).toEqual({ plan: "fleet", pro: true });
  expect(pickEntitlement([{ plan: "none", pro: false }])).toEqual({ plan: "none", pro: false });
  expect(pickEntitlement([{ plan: "none", pro: true }])).toEqual({ plan: "watch", pro: true });
});
