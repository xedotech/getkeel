import { createHmac, timingSafeEqual } from "node:crypto";

const LIVE_API_BASE = "https://api.bachs.io";
const SANDBOX_API_BASE = "https://sandbox-api.bachs.io";

export type BachsCheckoutSession = {
  checkout_id: string;
  checkout_url: string;
  status: string;
  expires_at?: string;
  created_at?: string;
  reference?: string | null;
};

export type CreateCheckoutSessionInput = {
  productId: string;
  successUrl: string;
  cancelUrl?: string;
  customerEmail?: string;
  customerName?: string;
  metadata?: Record<string, string>;
};

export type BachsWebhookEvent = {
  id: string;
  type: string;
  created_at?: string;
  organization_id?: string;
  data: Record<string, unknown>;
};

export class BachsError extends Error {
  readonly status: number;
  readonly errorCode?: string;

  constructor(message: string, status: number, errorCode?: string) {
    super(message);
    this.name = "BachsError";
    this.status = status;
    this.errorCode = errorCode;
  }
}

export function hasBachsApiKey(): boolean {
  return Boolean(process.env.BACHS_API_KEY?.trim());
}

/** Live by default. Sandbox keys (`sk_sandbox_`) select sandbox unless BACHS_API_BASE is set. */
export function bachsApiBase(): string {
  const fromEnv = process.env.BACHS_API_BASE?.trim().replace(/\/$/, "");
  if (fromEnv) return fromEnv;
  const key = process.env.BACHS_API_KEY?.trim() ?? "";
  if (key.startsWith("sk_sandbox_")) return SANDBOX_API_BASE;
  return LIVE_API_BASE;
}

function requireApiKey(): string {
  const key = process.env.BACHS_API_KEY?.trim();
  if (!key) {
    throw new Error("BACHS_API_KEY is not set");
  }
  return key;
}

function customerNameFor(email: string, name?: string): string {
  const trimmed = name?.trim();
  if (trimmed) return trimmed;
  const local = email.split("@")[0]?.trim();
  return local || "Keel customer";
}

export async function createCheckoutSession(
  input: CreateCheckoutSessionInput,
): Promise<BachsCheckoutSession> {
  const key = requireApiKey();
  const body: Record<string, unknown> = {
    product_cart: [{ product_id: input.productId, quantity: 1 }],
    success_url: input.successUrl,
    billing_currency: "USD",
    // Recurring products become subscriptions; Bachs subscriptions are USD card only.
    payment_method_options: {
      card: { currencies: ["USD"] },
    },
  };
  if (input.cancelUrl) body.cancel_url = input.cancelUrl;

  const email = input.customerEmail?.trim();
  if (!email) {
    throw new BachsError("Missing required field(s): customer", 400, "VALIDATION_ERROR");
  }
  body.customer = {
    email,
    name: customerNameFor(email, input.customerName),
  };
  if (input.metadata && Object.keys(input.metadata).length > 0) {
    body.metadata = input.metadata;
  }

  const response = await fetch(`${bachsApiBase()}/v1/checkout-sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const text = await response.text();
  if (!response.ok) {
    let detail = `Bachs checkout failed (${response.status})`;
    let errorCode: string | undefined;
    try {
      const json: unknown = JSON.parse(text);
      if (json && typeof json === "object" && !Array.isArray(json)) {
        const rec = json as Record<string, unknown>;
        if (typeof rec.detail === "string" && rec.detail.trim()) {
          detail = rec.detail;
        }
        if (typeof rec.error_code === "string") errorCode = rec.error_code;
      }
    } catch {
      // non-JSON error body
    }
    throw new BachsError(detail, response.status, errorCode);
  }

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new BachsError("Invalid checkout session response", 500);
  }
  if (!json || typeof json !== "object" || Array.isArray(json)) {
    throw new BachsError("Invalid checkout session response", 500);
  }
  const rec = json as Record<string, unknown>;
  const checkoutUrl = typeof rec.checkout_url === "string" ? rec.checkout_url : "";
  const checkoutId = typeof rec.checkout_id === "string" ? rec.checkout_id : "";
  if (!checkoutUrl) {
    throw new BachsError("Checkout URL missing", 500);
  }
  return {
    checkout_id: checkoutId,
    checkout_url: checkoutUrl,
    status: typeof rec.status === "string" ? rec.status : "open",
    expires_at: typeof rec.expires_at === "string" ? rec.expires_at : undefined,
    created_at: typeof rec.created_at === "string" ? rec.created_at : undefined,
    reference: typeof rec.reference === "string" ? rec.reference : null,
  };
}

/**
 * Verify X-Bachs-Timestamp + X-Bachs-Signature.
 * HMAC-SHA256 hex digest of "{timestamp}.{raw_body}", 300s skew tolerance.
 * https://docs.bachs.io/guides/webhooks/overview
 */
export function verifyWebhookSignature(
  rawBody: string,
  timestampHeader: string | null,
  signatureHeader: string | null,
  secret: string,
  toleranceSeconds = 300,
): boolean {
  if (!timestampHeader || !signatureHeader || !secret) return false;
  const timestamp = Number.parseInt(timestampHeader, 10);
  if (!Number.isFinite(timestamp)) return false;
  if (Math.abs(Date.now() / 1000 - timestamp) > toleranceSeconds) {
    return false;
  }

  const message = `${timestamp}.${rawBody}`;
  const expected = createHmac("sha256", secret).update(message, "utf8").digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signatureHeader);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function parseWebhookEvent(rawBody: string): BachsWebhookEvent {
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    throw new Error("Invalid webhook payload");
  }
  if (!json || typeof json !== "object" || Array.isArray(json)) {
    throw new Error("Invalid webhook payload");
  }
  const rec = json as Record<string, unknown>;
  if (typeof rec.id !== "string" || typeof rec.type !== "string") {
    throw new Error("Invalid webhook payload");
  }
  const data =
    rec.data && typeof rec.data === "object" && !Array.isArray(rec.data)
      ? (rec.data as Record<string, unknown>)
      : {};
  return {
    id: rec.id,
    type: rec.type,
    created_at: typeof rec.created_at === "string" ? rec.created_at : undefined,
    organization_id:
      typeof rec.organization_id === "string" ? rec.organization_id : undefined,
    data,
  };
}
