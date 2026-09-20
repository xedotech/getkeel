import { afterEach, expect, test } from "bun:test";
import {
  getFleetCheckoutHref,
  getWatchCheckoutHref,
  planForProductId,
  planIsPro,
  watchLimitForPlan,
} from "../src/lib/plans";

const KEYS = [
  "NEXT_PUBLIC_BACHS_PRODUCT_ID",
  "BACHS_PRODUCT_ID",
  "NEXT_PUBLIC_BACHS_FLEET_PRODUCT_ID",
  "BACHS_FLEET_PRODUCT_ID",
] as const;

const saved: Record<string, string | undefined> = {};
for (const key of KEYS) saved[key] = process.env[key];

afterEach(() => {
  for (const key of KEYS) {
    const value = saved[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test("plan limits: free 0, watch 1, fleet 5", () => {
  expect(watchLimitForPlan("none")).toBe(0);
  expect(watchLimitForPlan("watch")).toBe(1);
  expect(watchLimitForPlan("fleet")).toBe(5);
  expect(planIsPro("none")).toBe(false);
  expect(planIsPro("watch")).toBe(true);
  expect(planIsPro("fleet")).toBe(true);
});

test("checkout hrefs come from env product ids, never invented", () => {
  delete process.env.NEXT_PUBLIC_BACHS_PRODUCT_ID;
  delete process.env.BACHS_PRODUCT_ID;
  delete process.env.NEXT_PUBLIC_BACHS_FLEET_PRODUCT_ID;
  delete process.env.BACHS_FLEET_PRODUCT_ID;
  expect(getWatchCheckoutHref()).toBe("");
  expect(getFleetCheckoutHref()).toBe("");

  process.env.NEXT_PUBLIC_BACHS_PRODUCT_ID = "prod_watch_test";
  process.env.NEXT_PUBLIC_BACHS_FLEET_PRODUCT_ID = "prod_fleet_test";
  expect(getWatchCheckoutHref()).toBe("/checkout?products=prod_watch_test");
  expect(getFleetCheckoutHref()).toBe("/checkout?products=prod_fleet_test");
  expect(planForProductId("prod_fleet_test")).toBe("fleet");
  expect(planForProductId("prod_watch_test")).toBe("watch");
  expect(planForProductId("something-else")).toBe("watch");
});
