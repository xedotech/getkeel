import { planIsPro, type Plan } from "./plans";

export type EntitlementSource =
  | "order.paid"
  | "customer.state_changed"
  | "subscription.paid"
  | "checkout.completed"
  | "subscription.expired"
  | "subscription.paused"
  | "collection.succeeded"
  | "invoice.paid"
  | "customer.subscription.created"
  | "customer.subscription.updated"
  | "customer.subscription.deleted";

export type Entitlement = {
  email: string | null;
  externalCustomerId: string | null;
  pro: boolean;
  plan: Plan;
  updatedAt: string;
  source: EntitlementSource;
};

export type EntitlementLookup = {
  plan: Plan;
  pro: boolean;
};

type Store = Record<string, Entitlement>;

const PATHNAME = "keel-entitlements.json";

function keysFor(input: {
  email?: string | null;
  externalCustomerId?: string | null;
}): string[] {
  const keys: string[] = [];
  const email = input.email?.trim().toLowerCase();
  if (email) keys.push(`email:${email}`);
  const ext = input.externalCustomerId?.trim();
  if (ext) keys.push(`ext:${ext}`);
  return keys;
}

export function normalizePlan(raw: unknown, pro?: boolean): Plan {
  if (raw === "watch" || raw === "fleet" || raw === "none") return raw;
  return pro ? "watch" : "none";
}

/** If plan is omitted, keep existing or default watch when pro is true. */
export function resolvePlan(input: {
  plan?: Plan | null;
  pro: boolean;
  existing?: Plan | null;
}): Plan {
  if (input.plan === "none" || input.plan === "watch" || input.plan === "fleet") {
    return input.plan;
  }
  if (!input.pro) return "none";
  if (input.existing === "watch" || input.existing === "fleet") return input.existing;
  return "watch";
}

export function planFromGrantMetadata(input: {
  metadataPlan?: string | null;
  productId?: string | null;
  fleetProductId?: string | null;
  watchProductId?: string | null;
}): Plan | undefined {
  if (input.metadataPlan === "fleet") return "fleet";
  if (input.metadataPlan === "watch") return "watch";
  const productId = input.productId?.trim() || "";
  const fleetId = input.fleetProductId?.trim() || "";
  if (fleetId && productId && productId === fleetId) return "fleet";
  const watchId = input.watchProductId?.trim() || "";
  if (watchId && productId && productId === watchId) return "watch";
  if (productId) return "watch";
  return undefined;
}

export function pickEntitlement(records: Array<Pick<Entitlement, "plan" | "pro">>): EntitlementLookup {
  const plans = records.map((r) => normalizePlan(r.plan, r.pro));
  if (plans.includes("fleet")) return { plan: "fleet", pro: true };
  if (plans.includes("watch") || records.some((r) => r.pro)) return { plan: "watch", pro: true };
  return { plan: "none", pro: false };
}

async function readStore(token: string): Promise<Store> {
  const { list } = await import("@vercel/blob");
  try {
    const listed = await list({ prefix: PATHNAME, token, limit: 20 });
    const hit = listed.blobs.find(
      (b) => b.pathname === PATHNAME || b.pathname.endsWith(`/${PATHNAME}`),
    );
    if (!hit?.url) return {};
    const current = await fetch(hit.url);
    if (!current.ok) return {};
    const json: unknown = await current.json();
    if (!json || typeof json !== "object" || Array.isArray(json)) return {};
    return json as Store;
  } catch {
    return {};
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

function existingPlan(store: Store, keys: string[]): Plan | null {
  for (const key of keys) {
    const rec = store[key];
    if (!rec) continue;
    return normalizePlan(rec.plan, rec.pro);
  }
  return null;
}

export async function persistEntitlement(input: {
  email?: string | null;
  externalCustomerId?: string | null;
  pro: boolean;
  plan?: Plan | null;
  source: Entitlement["source"];
}): Promise<void> {
  const email = input.email?.trim() || null;
  const externalCustomerId = input.externalCustomerId?.trim() || null;
  const keys = keysFor({ email, externalCustomerId });
  if (keys.length === 0) {
    console.log("[keel entitlements] skipped (no email or externalCustomerId)");
    return;
  }

  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) {
    console.log("[keel entitlements] recorded (no BLOB_READ_WRITE_TOKEN)", {
      keyedByEmail: Boolean(email),
      keyedByExternalId: Boolean(externalCustomerId),
      pro: input.pro,
      plan: input.plan ?? null,
      source: input.source,
    });
    return;
  }

  const store = await readStore(token);
  const plan = resolvePlan({
    plan: input.plan,
    pro: input.pro,
    existing: existingPlan(store, keys),
  });
  const entitlement: Entitlement = {
    email,
    externalCustomerId,
    plan,
    pro: planIsPro(plan),
    updatedAt: new Date().toISOString(),
    source: input.source,
  };
  for (const key of keys) store[key] = entitlement;
  await writeStore(token, store);
}

export async function getEntitlement(input: {
  email?: string | null;
  githubId?: string | null;
  login?: string | null;
}): Promise<EntitlementLookup> {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) return { plan: "none", pro: false };

  const store = await readStore(token);
  const keys = [
    ...keysFor({ email: input.email }),
    ...keysFor({ externalCustomerId: input.githubId }),
    ...keysFor({ externalCustomerId: input.login }),
  ];
  const records = keys.map((key) => store[key]).filter((r): r is Entitlement => Boolean(r));
  return pickEntitlement(records);
}

export async function hasProEntitlement(input: {
  email?: string | null;
  githubId?: string | null;
  login?: string | null;
}): Promise<boolean> {
  const ent = await getEntitlement(input);
  return ent.pro;
}
