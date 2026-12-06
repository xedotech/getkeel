import dns from "node:dns";
import { isIP } from "node:net";

type Ipv4Cidr = {
  net: number;
  mask: number;
};

const BLOCKED_IPV4_CIDR_STRINGS = [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "224.0.0.0/4",
  "240.0.0.0/4",
] as const;

const BLOCKED_HOST_EXACT = new Set([
  "localhost",
  "local",
  "internal",
  "arpa",
  "metadata.google.internal",
]);

const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".arpa"] as const;

function parseIpv4Int(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let result = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith("0")) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    result = ((result << 8) | octet) >>> 0;
  }
  return result;
}

function parseIpv4Cidr(cidr: string): Ipv4Cidr {
  const [base, prefixStr] = cidr.split("/");
  const baseInt = parseIpv4Int(base);
  const prefix = Number(prefixStr);
  if (baseInt === null || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    throw new Error(`Invalid IPv4 CIDR: ${cidr}`);
  }
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return { net: (baseInt & mask) >>> 0, mask };
}

const BLOCKED_IPV4_CIDRS: readonly Ipv4Cidr[] = BLOCKED_IPV4_CIDR_STRINGS.map(parseIpv4Cidr);

function isBlockedIpv4Int(ipInt: number): boolean {
  for (const cidr of BLOCKED_IPV4_CIDRS) {
    if (((ipInt & cidr.mask) >>> 0) === cidr.net) {
      return true;
    }
  }
  return false;
}

function parseIpv6Hextets(ip: string): number[] | null {
  const lower = ip.toLowerCase();
  const doubleColonParts = lower.split("::");
  if (doubleColonParts.length > 2) return null;

  const parseSide = (part: string): number[] | null => {
    if (!part) return [];
    const tokens = part.split(":");
    const out: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.includes(".")) {
        if (i !== tokens.length - 1) return null;
        const v4 = parseIpv4Int(tok);
        if (v4 === null) return null;
        out.push((v4 >>> 16) & 0xffff, v4 & 0xffff);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
        out.push(Number.parseInt(tok, 16));
      }
    }
    return out;
  };

  const left = parseSide(doubleColonParts[0]);
  if (!left) return null;
  if (doubleColonParts.length === 1) {
    return left.length === 8 ? left : null;
  }

  const right = parseSide(doubleColonParts[1]);
  if (!right) return null;
  const missing = 8 - left.length - right.length;
  if (missing < 1) return null;
  return [...left, ...Array<number>(missing).fill(0), ...right];
}

function isBlockedIpv6(ip: string): boolean {
  const h = parseIpv6Hextets(ip);
  if (!h) return true;

  const [h0, h1, h2, h3, h4, h5, h6, h7] = h;

  // ::, ::1, and IPv4-compatible ::/96
  if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0) {
    if (h6 === 0 && (h7 === 0 || h7 === 1)) return true;
    return isBlockedIpv4Int(((h6 << 16) | h7) >>> 0);
  }

  // IPv4-mapped ::ffff:0:0/96
  if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0xffff) {
    return isBlockedIpv4Int(((h6 << 16) | h7) >>> 0);
  }

  // NAT64 well-known 64:ff9b::/96 and local-use 64:ff9b:1::/48
  if (h0 === 0x0064 && h1 === 0xff9b) {
    if (h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0) {
      return isBlockedIpv4Int(((h6 << 16) | h7) >>> 0);
    }
    if (h2 === 0x0001) return true;
  }

  // fc00::/7 (Unique Local Addresses)
  if ((h0 & 0xfe00) === 0xfc00) return true;

  // fe80::/10 (Link-local) and fec0::/10 (Deprecated site-local)
  if ((h0 & 0xffc0) === 0xfe80) return true;
  if ((h0 & 0xffc0) === 0xfec0) return true;

  // ff00::/8 (Multicast)
  if ((h0 & 0xff00) === 0xff00) return true;

  return false;
}

function cleanIpInput(ip: string): string {
  let s = ip.trim().toLowerCase();
  if (s.startsWith("[") && s.endsWith("]")) {
    s = s.slice(1, -1);
  }
  return s;
}

/**
 * Returns true if the given IP string belongs to a loopback, private, link-local,
 * metadata, CGNAT, multicast, reserved, or unparseable IP range.
 */
export function isBlockedIp(ip: string): boolean {
  if (typeof ip !== "string") return true;
  const cleaned = cleanIpInput(ip);
  if (!cleaned || cleaned.includes("%")) return true;

  const family = isIP(cleaned);
  if (family === 4) {
    const v4 = parseIpv4Int(cleaned);
    return v4 === null || isBlockedIpv4Int(v4);
  }
  if (family === 6) {
    return isBlockedIpv6(cleaned);
  }
  return true;
}

function normalizeHostname(rawHostname: string): string {
  let host = rawHostname.toLowerCase();
  if (host.startsWith("[") && host.endsWith("]")) {
    host = host.slice(1, -1);
  }
  return host.replace(/\.+$/, "");
}

function isBlockedHostname(host: string): boolean {
  if (BLOCKED_HOST_EXACT.has(host)) return true;
  return BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

function validatePublicUrlSyntax(rawUrl: string): {
  url: URL;
  host: string;
  isIpLiteral: boolean;
} {
  if (typeof rawUrl !== "string") {
    throw new Error("URL must be a string.");
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\r\n\t]/.test(trimmed)) {
    throw new Error("URL is empty or contains disallowed whitespace.");
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error("Invalid URL.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`Unsupported URL scheme: ${url.protocol}`);
  }
  if (url.username || url.password) {
    throw new Error("Embedded URL credentials are not allowed.");
  }

  const host = normalizeHostname(url.hostname);
  if (!host || host.includes("%")) {
    throw new Error("Invalid URL hostname.");
  }
  if (isBlockedHostname(host)) {
    throw new Error(`Blocked internal hostname: ${host}`);
  }

  const ipFamily = isIP(host);
  if (ipFamily !== 0) {
    if (isBlockedIp(host)) {
      throw new Error(`Blocked IP address: ${host}`);
    }
    return { url, host, isIpLiteral: true };
  }

  if (!host.includes(".") || host.split(".").some((label) => !label)) {
    throw new Error(`Single-label or malformed hostname rejected: ${host}`);
  }

  return { url, host, isIpLiteral: false };
}

/**
 * Synchronous validation for public http(s) URLs (no DNS resolution).
 * Suitable for request validation before persisting webhook or homepage URLs.
 */
export function isValidPublicWebhookUrl(rawUrl: string): boolean {
  try {
    validatePublicUrlSyntax(rawUrl);
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates that a URL targets a public http(s) host and resolves (if not an IP literal)
 * exclusively to non-blocked public IP addresses via DNS lookup.
 */
export async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  const { url, host, isIpLiteral } = validatePublicUrlSyntax(rawUrl);
  if (isIpLiteral) return url;

  const records = await dns.promises.lookup(host, { all: true });
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error(`DNS lookup returned no addresses for ${host}`);
  }

  for (const record of records) {
    if (!record?.address || isBlockedIp(record.address)) {
      throw new Error(`Hostname ${host} resolves to a blocked IP address.`);
    }
  }

  return url;
}
