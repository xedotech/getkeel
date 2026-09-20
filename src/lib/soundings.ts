import type { Label } from "./score";

export type Sounding = {
  owner: string;
  repo: string;
  score: number;
  label: Label;
};

const KEY = "recent-soundings";
const MAX = 20;
const TTL = 60 * 60 * 24 * 7;

let memory: Sounding[] = [];

function isSounding(v: unknown): v is Sounding {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.owner === "string" &&
    typeof o.repo === "string" &&
    typeof o.score === "number" &&
    (o.label === "Docked" ||
      o.label === "Underway" ||
      o.label === "Drifting" ||
      o.label === "Vapor")
  );
}

function merge(list: Sounding[], item: Sounding): Sounding[] {
  const key = `${item.owner}/${item.repo}`.toLowerCase();
  return [item, ...list.filter((s) => `${s.owner}/${s.repo}`.toLowerCase() !== key)].slice(
    0,
    MAX,
  );
}

async function runtimeCache(): Promise<{
  get: (key: string) => Promise<unknown>;
  set: (key: string, value: unknown, opts?: { ttl?: number; name?: string }) => Promise<unknown>;
} | null> {
  try {
    const mod = await import("@vercel/functions");
    if (typeof mod.getCache !== "function") return null;
    return mod.getCache({ namespace: "keel" });
  } catch {
    return null;
  }
}

export async function recordSounding(item: Sounding): Promise<void> {
  try {
    const cache = await runtimeCache();
    let list = memory;
    if (cache) {
      const stored = await cache.get(KEY);
      if (Array.isArray(stored)) list = stored.filter(isSounding);
    }
    const next = merge(list, item);
    memory = next;
    if (cache) {
      await cache.set(KEY, next, { ttl: TTL, name: "recent-soundings" });
    }
  } catch {
    memory = merge(memory, item);
  }
}

export async function listSoundings(): Promise<Sounding[]> {
  try {
    const cache = await runtimeCache();
    if (cache) {
      const stored = await cache.get(KEY);
      if (Array.isArray(stored)) {
        memory = stored.filter(isSounding);
        return memory;
      }
    }
  } catch {
    // in-memory fallback
  }
  return memory;
}
