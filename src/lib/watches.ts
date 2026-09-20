import { randomUUID } from "node:crypto";
import { watchLimitForPlan, type Plan } from "./plans";
import type { Launch } from "./blockers";

export type CanaryStatus = "ok" | "fail" | "skip";

export type WatchBlocker = { id: string; title: string };

export type Watch = {
  id: string;
  owner: string;
  repo: string;
  checkoutPath?: string;
  webhookUrl?: string;
  githubId: string;
  login: string | null;
  email: string | null;
  createdAt: string;
  lastCheckAt: string | null;
  lastLaunch: Launch | null;
  lastScore: number | null;
  lastCanary: CanaryStatus | null;
  lastBlockers: WatchBlocker[];
};

export type PublicWatch = Omit<Watch, "webhookUrl"> & {
  hasWebhook: boolean;
  webhookHost: string | null;
};

export class WatchLimitError extends Error {
  readonly limit: number;
  readonly plan: Plan;
  constructor(plan: Plan, limit: number) {
    super(`Watch limit reached (${limit} hull${limit === 1 ? "" : "s"} on ${plan}).`);
    this.name = "WatchLimitError";
    this.limit = limit;
    this.plan = plan;
  }
}

export class WatchNotFoundError extends Error {
  constructor() {
    super("Watch not found.");
    this.name = "WatchNotFoundError";
  }
}

type Store = { watches: Watch[] };

const PATHNAME = "keel-watches.json";

export function webhookPrefix(url: string): string {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.host}`;
  } catch {
    return "(invalid)";
  }
}

export function toPublicWatch(watch: Watch): PublicWatch {
  const { webhookUrl, ...rest } = watch;
  const url = webhookUrl?.trim();
  return {
    ...rest,
    hasWebhook: Boolean(url),
    webhookHost: url ? webhookPrefix(url) : null,
  };
}

function emptyStore(): Store {
  return { watches: [] };
}

async function readStore(token: string): Promise<Store> {
  const { list } = await import("@vercel/blob");
  try {
    const listed = await list({ prefix: PATHNAME, token, limit: 20 });
    const hit = listed.blobs.find(
      (b) => b.pathname === PATHNAME || b.pathname.endsWith(`/${PATHNAME}`),
    );
    if (!hit?.url) return emptyStore();
    const current = await fetch(hit.url);
    if (!current.ok) return emptyStore();
    const json: unknown = await current.json();
    if (!json || typeof json !== "object" || Array.isArray(json)) return emptyStore();
    const watches = (json as { watches?: unknown }).watches;
    if (!Array.isArray(watches)) return emptyStore();
    return { watches: watches.filter(isWatch) };
  } catch {
    return emptyStore();
  }
}

async function writeStore(token: string, store: Store): Promise<void> {
  const { put } = await import("@vercel/blob");
  await put(PATHNAME, JSON.stringify(store), {
    access: "private",
    token,
    addRandomSuffix: false,
    allowOverwrite: true,
  });
}

function isWatch(value: unknown): value is Watch {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const o = value as Record<string, unknown>;
  return (
    typeof o.id === "string" &&
    typeof o.owner === "string" &&
    typeof o.repo === "string" &&
    typeof o.githubId === "string" &&
    typeof o.createdAt === "string"
  );
}

function requireToken(): string {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) {
    throw new Error("BLOB_READ_WRITE_TOKEN is not set");
  }
  return token;
}

export async function listWatches(githubId: string): Promise<Watch[]> {
  const id = githubId.trim();
  if (!id) return [];
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) return [];
  const store = await readStore(token);
  return store.watches.filter((w) => w.githubId === id);
}

export async function listAllWatches(): Promise<Watch[]> {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) return [];
  const store = await readStore(token);
  return store.watches;
}

export async function addWatch(input: {
  owner: string;
  repo: string;
  checkoutPath?: string;
  webhookUrl?: string;
  githubId: string;
  login: string | null;
  email: string | null;
  plan: Plan;
}): Promise<Watch> {
  const token = requireToken();
  const store = await readStore(token);
  const githubId = input.githubId.trim();
  const mine = store.watches.filter((w) => w.githubId === githubId);
  const owner = input.owner.trim();
  const repo = input.repo.trim();
  const dup = mine.find(
    (w) => w.owner.toLowerCase() === owner.toLowerCase() && w.repo.toLowerCase() === repo.toLowerCase(),
  );
  if (dup) return dup;

  const limit = watchLimitForPlan(input.plan);
  if (mine.length >= limit) {
    throw new WatchLimitError(input.plan, limit);
  }

  const checkoutPath = normalizeCheckoutPath(input.checkoutPath);
  const webhookUrl = normalizeWebhookUrl(input.webhookUrl);
  const watch: Watch = {
    id: randomUUID(),
    owner,
    repo,
    ...(checkoutPath ? { checkoutPath } : {}),
    ...(webhookUrl ? { webhookUrl } : {}),
    githubId,
    login: input.login,
    email: input.email,
    createdAt: new Date().toISOString(),
    lastCheckAt: null,
    lastLaunch: null,
    lastScore: null,
    lastCanary: null,
    lastBlockers: [],
  };
  store.watches.push(watch);
  await writeStore(token, store);
  return watch;
}

export async function deleteWatch(githubId: string, id: string): Promise<boolean> {
  const token = requireToken();
  const store = await readStore(token);
  const before = store.watches.length;
  store.watches = store.watches.filter((w) => !(w.id === id && w.githubId === githubId));
  if (store.watches.length === before) return false;
  await writeStore(token, store);
  return true;
}

export async function getWatch(githubId: string, id: string): Promise<Watch | null> {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) return null;
  const store = await readStore(token);
  return store.watches.find((w) => w.id === id && w.githubId === githubId) ?? null;
}

export async function updateCheckResult(
  id: string,
  patch: {
    lastCheckAt: string;
    lastLaunch: Launch | null;
    lastScore: number | null;
    lastCanary: CanaryStatus;
    lastBlockers: WatchBlocker[];
  },
): Promise<Watch | null> {
  const token = requireToken();
  const store = await readStore(token);
  const idx = store.watches.findIndex((w) => w.id === id);
  if (idx < 0) return null;
  const next: Watch = {
    ...store.watches[idx],
    lastCheckAt: patch.lastCheckAt,
    lastLaunch: patch.lastLaunch,
    lastScore: patch.lastScore,
    lastCanary: patch.lastCanary,
    lastBlockers: patch.lastBlockers,
  };
  store.watches[idx] = next;
  await writeStore(token, store);
  return next;
}

export function normalizeCheckoutPath(raw?: string | null): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return "/checkout";
  if (trimmed.includes("://") || trimmed.includes("\\") || trimmed.includes("..")) return undefined;
  const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  if (path.startsWith("//") || path.length > 200) return undefined;
  return path;
}

export function normalizeWebhookUrl(raw?: string | null): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
  if (trimmed.length > 2000) return undefined;
  return url.toString();
}
