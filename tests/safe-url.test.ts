import dns from "node:dns";
import { afterEach, describe, expect, test } from "bun:test";
import { probeCanary } from "../src/lib/canary";
import { probeHomepage } from "../src/lib/github";
import {
  getAppOrigin,
  resolveOriginFromHeaders,
  sanitizeHostHeader,
} from "../src/lib/host";
import {
  assertSafePublicUrl,
  isBlockedIp,
  isValidPublicWebhookUrl,
} from "../src/lib/safe-url";
import { DEFAULT_PUBLIC_ORIGIN } from "../src/lib/verdict";
import { postWatchWebhook } from "../src/lib/watch-check";
import { normalizeWebhookUrl, type Watch } from "../src/lib/watches";

const originalLookup = dns.promises.lookup;
const originalFetch = globalThis.fetch;
const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;
const originalAuthUrl = process.env.AUTH_URL;
const originalVercelUrl = process.env.VERCEL_URL;

afterEach(() => {
  dns.promises.lookup = originalLookup;
  globalThis.fetch = originalFetch;
  if (originalAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
  else process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
  if (originalAuthUrl === undefined) delete process.env.AUTH_URL;
  else process.env.AUTH_URL = originalAuthUrl;
  if (originalVercelUrl === undefined) delete process.env.VERCEL_URL;
  else process.env.VERCEL_URL = originalVercelUrl;
});

function mockLookup(
  impl: (hostname: string) => Promise<Array<{ address: string; family: number }>>,
): void {
  dns.promises.lookup = ((hostname: string) => impl(hostname)) as typeof dns.promises.lookup;
}

describe("isBlockedIp", () => {
  test("blocks private, loopback, link-local, CGNAT, multicast, and reserved IPv4 addresses", () => {
    const blocked = [
      "0.0.0.0",
      "0.1.2.3",
      "10.0.0.1",
      "10.255.255.254",
      "100.64.0.1",
      "100.127.255.254",
      "127.0.0.1",
      "127.255.255.254",
      "169.254.169.254",
      "169.254.0.1",
      "172.16.0.1",
      "172.31.255.254",
      "192.0.0.1",
      "192.0.2.1",
      "192.168.1.1",
      "198.18.0.1",
      "198.19.255.254",
      "224.0.0.1",
      "240.0.0.1",
      "255.255.255.255",
    ];
    for (const ip of blocked) {
      expect(isBlockedIp(ip)).toBe(true);
    }
  });

  test("allows public IPv4 addresses including boundary neighbors", () => {
    const allowed = [
      "1.1.1.1",
      "8.8.8.8",
      "93.184.216.34",
      "100.63.255.255",
      "100.128.0.1",
      "172.15.255.255",
      "172.32.0.1",
      "198.17.255.255",
      "198.20.0.1",
    ];
    for (const ip of allowed) {
      expect(isBlockedIp(ip)).toBe(false);
    }
  });

  test("blocks loopback, ULA, link-local, multicast, and IPv4-mapped IPv6 addresses", () => {
    const blocked = [
      "::",
      "::1",
      "[::1]",
      "fc00::1",
      "fd00::1",
      "fe80::1",
      "fe80::1%eth0",
      "ff02::1",
      "::ffff:127.0.0.1",
      "::ffff:7f00:1",
      "::ffff:169.254.169.254",
      "::ffff:10.0.0.1",
      "::ffff:192.168.1.1",
      "0:0:0:0:0:ffff:7f00:1",
      "::127.0.0.1",
    ];
    for (const ip of blocked) {
      expect(isBlockedIp(ip)).toBe(true);
    }
  });

  test("allows public IPv6 and fails closed on invalid strings", () => {
    expect(isBlockedIp("2606:4700:4700::1111")).toBe(false);
    expect(isBlockedIp("2001:4860:4860::8888")).toBe(false);
    expect(isBlockedIp("::ffff:8.8.8.8")).toBe(false);
    expect(isBlockedIp("")).toBe(true);
    expect(isBlockedIp("not-an-ip")).toBe(true);
  });
});

describe("URL validation & assertSafePublicUrl", () => {
  test("rejects internal hosts, private IPs, credentials, and unsafe schemes", async () => {
    const badUrls = [
      "http://localhost/hook",
      "https://sub.localhost:3000/hook",
      "http://localhost./hook",
      "http://127.0.0.1/hook",
      "http://127.1/",
      "http://2130706433/",
      "http://0x7f000001/",
      "http://169.254.169.254/latest/meta-data/",
      "http://10.0.0.1/",
      "http://172.16.0.1/",
      "http://192.168.1.1/",
      "http://100.64.0.1/",
      "http://0.0.0.0/",
      "http://[::1]/",
      "http://[::ffff:127.0.0.1]/",
      "http://[fd00::1]/",
      "http://[fe80::1]/",
      "http://metadata.google.internal/computeMetadata/v1/",
      "http://printer.local/",
      "http://vault.internal/",
      "http://1.0.0.127.in-addr.arpa/",
      "http://redis:6379/",
      "https://user:pass@example.com/hook",
      "https://secret@example.com/hook",
      "javascript:alert(1)",
      "file:///etc/passwd",
      "ftp://example.com/file",
      "",
    ];

    for (const raw of badUrls) {
      expect(isValidPublicWebhookUrl(raw)).toBe(false);
      await expect(assertSafePublicUrl(raw)).rejects.toThrow();
    }
  });

  test("validates DNS lookup results and rejects mixed or empty answers", async () => {
    mockLookup(async () => [{ address: "127.0.0.1", family: 4 }]);
    await expect(assertSafePublicUrl("https://rebind.example.com/hook")).rejects.toThrow();

    mockLookup(async () => [
      { address: "93.184.216.34", family: 4 },
      { address: "10.0.0.5", family: 4 },
    ]);
    await expect(assertSafePublicUrl("https://dual.example.com/hook")).rejects.toThrow();

    mockLookup(async () => []);
    await expect(assertSafePublicUrl("https://empty.example.com/hook")).rejects.toThrow();

    mockLookup(async () => {
      throw new Error("ENOTFOUND");
    });
    await expect(assertSafePublicUrl("https://missing.example.com/hook")).rejects.toThrow();

    mockLookup(async () => [
      { address: "93.184.216.34", family: 4 },
      { address: "2606:4700:4700::1111", family: 6 },
    ]);
    const safe = await assertSafePublicUrl("https://example.com/webhook");
    expect(safe.toString()).toBe("https://example.com/webhook");
  });

  test("allows public IP literals directly", async () => {
    expect(isValidPublicWebhookUrl("https://93.184.216.34/hook")).toBe(true);
    const parsed = await assertSafePublicUrl("https://93.184.216.34/hook");
    expect(parsed.hostname).toBe("93.184.216.34");
  });
});

describe("SSRF integration in canary, github, watch-check, and watches", () => {
  test("probeCanary blocks initial internal URL and unsafe redirect hops without fetching", async () => {
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls++;
      return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;

    expect(await probeCanary("http://127.0.0.1:8080/checkout")).toBe("fail");
    expect(fetchCalls).toBe(0);

    mockLookup(async () => [{ address: "93.184.216.34", family: 4 }]);
    const seenUrls: string[] = [];
    globalThis.fetch = (async (input: string | URL) => {
      seenUrls.push(String(input));
      return new Response(null, {
        status: 302,
        headers: { location: "http://169.254.169.254/latest/meta-data/" },
      });
    }) as unknown as typeof fetch;

    expect(await probeCanary("https://example.com/checkout")).toBe("fail");
    expect(seenUrls).toEqual(["https://example.com/checkout"]);
  });

  test("probeHomepage validates initial URL, manual redirect hops, and max 5 redirects", async () => {
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls++;
      return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;

    expect(await probeHomepage("http://10.0.0.1/")).toBe("fail");
    expect(fetchCalls).toBe(0);

    mockLookup(async () => [{ address: "93.184.216.34", family: 4 }]);
    const redirectModes: Array<string | undefined> = [];
    const seen: string[] = [];
    globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
      seen.push(String(input));
      redirectModes.push(init?.redirect);
      return new Response(null, {
        status: 302,
        headers: { location: "http://[::1]:3000/secret" },
      });
    }) as unknown as typeof fetch;

    expect(await probeHomepage("https://example.com/")).toBe("fail");
    expect(redirectModes).toEqual(["manual"]);
    expect(seen).toEqual(["https://example.com/"]);

    // Exceeds 5 redirect hops
    let hops = 0;
    globalThis.fetch = (async () => {
      hops++;
      return new Response(null, {
        status: 302,
        headers: { location: `https://example.com/step-${hops}` },
      });
    }) as unknown as typeof fetch;
    expect(await probeHomepage("https://example.com/start")).toBe("fail");
    expect(hops).toBe(6);

    // Succeeds within 5 redirect hops
    let okHop = 0;
    globalThis.fetch = (async () => {
      okHop++;
      if (okHop <= 2) {
        return new Response(null, {
          status: 302,
          headers: { location: `https://example.com/ok-${okHop}` },
        });
      }
      return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;
    expect(await probeHomepage("https://example.com/start")).toBe("ok");
  });

  test("normalizeWebhookUrl and postWatchWebhook enforce SSRF protection and redirect: error", async () => {
    expect(normalizeWebhookUrl("http://localhost:3000/hook")).toBeUndefined();
    expect(normalizeWebhookUrl("http://169.254.169.254/latest")).toBeUndefined();
    expect(normalizeWebhookUrl("https://user:pass@example.com/hook")).toBeUndefined();
    expect(normalizeWebhookUrl("javascript:alert(1)")).toBeUndefined();
    expect(normalizeWebhookUrl("https://hooks.example.com/keel")).toBe(
      "https://hooks.example.com/keel",
    );

    const baseWatch: Watch = {
      id: "w1",
      owner: "octocat",
      repo: "hello",
      webhookUrl: "http://127.0.0.1:9000/internal",
      githubId: "1",
      login: "octocat",
      email: null,
      createdAt: "2026-01-01T00:00:00Z",
      lastCheckAt: null,
      lastLaunch: "go",
      lastScore: 90,
      lastCanary: "ok",
      lastBlockers: [],
    };
    const snapshot = {
      lastCheckAt: "2026-01-02T00:00:00Z",
      lastLaunch: "no-go" as const,
      lastScore: 40,
      lastCanary: "fail" as const,
      lastBlockers: [],
    };

    let called = false;
    globalThis.fetch = (async () => {
      called = true;
      return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;

    await postWatchWebhook(baseWatch, snapshot, ["launch-no-go"]);
    expect(called).toBe(false);

    mockLookup(async () => [{ address: "93.184.216.34", family: 4 }]);
    let capturedRedirect: RequestRedirect | undefined;
    globalThis.fetch = (async (_input: string | URL, init?: RequestInit) => {
      called = true;
      capturedRedirect = init?.redirect;
      return new Response("ok", { status: 200 });
    }) as unknown as typeof fetch;

    await postWatchWebhook(
      { ...baseWatch, webhookUrl: "https://hooks.example.com/keel" },
      snapshot,
      ["launch-no-go"],
    );
    expect(called).toBe(true);
    expect(capturedRedirect).toBe("error");
  });
});

describe("host.ts Host-header sanitization", () => {
  test("sanitizeHostHeader rejects injection payloads and accepts valid hosts", () => {
    expect(sanitizeHostHeader("getkeel.vercel.app")).toBe("getkeel.vercel.app");
    expect(sanitizeHostHeader("localhost:3000")).toBe("localhost:3000");
    expect(sanitizeHostHeader("evil.com@getkeel.vercel.app")).toBeNull();
    expect(sanitizeHostHeader("evil.com/path")).toBeNull();
    expect(sanitizeHostHeader("evil.com whitespace")).toBeNull();
    expect(sanitizeHostHeader("evil.com\r\nX-Injected: 1")).toBeNull();
    expect(sanitizeHostHeader("https://evil.com")).toBeNull();
    expect(sanitizeHostHeader("evil.com:70000")).toBeNull();
    expect(sanitizeHostHeader("a..b")).toBeNull();
    expect(sanitizeHostHeader(".example.com")).toBeNull();
  });

  test("getAppOrigin sanitizes forwarded host & proto and falls back safely", async () => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.AUTH_URL;
    delete process.env.VERCEL_URL;

    const makeHeaders = (map: Record<string, string>) => ({
      get(name: string): string | null {
        const key = Object.keys(map).find((k) => k.toLowerCase() === name.toLowerCase());
        return key ? map[key] : null;
      },
    });

    expect(
      await getAppOrigin(makeHeaders({ "x-forwarded-host": "evil.com@good.com" })),
    ).toBe(DEFAULT_PUBLIC_ORIGIN);
    expect(
      await getAppOrigin(makeHeaders({ "x-forwarded-host": "evil.com/path" })),
    ).toBe(DEFAULT_PUBLIC_ORIGIN);
    expect(
      await getAppOrigin(makeHeaders({ host: "evil.com\r\nSet-Cookie: a=1" })),
    ).toBe(DEFAULT_PUBLIC_ORIGIN);
    expect(
      await getAppOrigin(makeHeaders({ "x-forwarded-host": "https://evil.com" })),
    ).toBe(DEFAULT_PUBLIC_ORIGIN);

    expect(
      await getAppOrigin(
        makeHeaders({
          "x-forwarded-host": "preview.getkeel.app",
          "x-forwarded-proto": "javascript",
        }),
      ),
    ).toBe("https://preview.getkeel.app");

    expect(
      await getAppOrigin(
        makeHeaders({
          "x-forwarded-host": "localhost:3000",
        }),
      ),
    ).toBe("http://localhost:3000");

    expect(
      await getAppOrigin(
        makeHeaders({
          "x-forwarded-host": "localhost.evil.com",
        }),
      ),
    ).toBe("https://localhost.evil.com");

    expect(
      resolveOriginFromHeaders(
        makeHeaders({
          host: "App.Example.com:8443",
          "x-forwarded-proto": "HTTPS",
        }),
      ),
    ).toBe("https://app.example.com:8443");
  });
});
