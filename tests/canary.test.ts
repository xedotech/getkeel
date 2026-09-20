import { expect, test } from "bun:test";
import { classifyCanary, isAuthOrPayLocation, joinCheckoutUrl } from "../src/lib/canary";

test("2xx is ok unless Auth.js configuration error page", () => {
  expect(classifyCanary({ status: 200, body: "<html>ok</html>" })).toBe("ok");
  expect(classifyCanary({ status: 204 })).toBe("ok");
  expect(
    classifyCanary({
      status: 200,
      body: "<h1>There is a problem with the server configuration.</h1>",
    }),
  ).toBe("fail");
});

test("3xx to github login, Bachs checkout, or Creem is ok", () => {
  expect(
    classifyCanary({ status: 302, location: "https://github.com/login/oauth/authorize?client_id=x" }),
  ).toBe("ok");
  expect(classifyCanary({ status: 302, location: "https://github.com/login" })).toBe("ok");
  expect(classifyCanary({ status: 303, location: "https://checkout.bachs.io/c/abc" })).toBe("ok");
  expect(classifyCanary({ status: 307, location: "https://www.creem.io/pay" })).toBe("ok");
  expect(classifyCanary({ status: 302, location: "https://example.com/elsewhere" })).toBe("fail");
});

test("404, 5xx, and network-like statuses fail", () => {
  expect(classifyCanary({ status: 404 })).toBe("fail");
  expect(classifyCanary({ status: 500 })).toBe("fail");
  expect(classifyCanary({ status: 502, body: "bad gateway" })).toBe("fail");
  expect(classifyCanary({ status: 401 })).toBe("fail");
});

test("auth/pay location matcher", () => {
  expect(isAuthOrPayLocation("https://github.com/login")).toBe(true);
  expect(isAuthOrPayLocation("https://www.github.com/login/oauth/authorize")).toBe(true);
  expect(isAuthOrPayLocation("https://checkout.bachs.io/session")).toBe(true);
  expect(isAuthOrPayLocation("https://creem.io/c/x")).toBe(true);
  expect(isAuthOrPayLocation("/relative")).toBe(false);
});

test("joinCheckoutUrl keeps checkout on the hull origin", () => {
  expect(joinCheckoutUrl("https://getkeel.vercel.app", "/checkout")).toBe(
    "https://getkeel.vercel.app/checkout",
  );
  expect(joinCheckoutUrl("https://getkeel.vercel.app/", "checkout")).toBe(
    "https://getkeel.vercel.app/checkout",
  );
});
