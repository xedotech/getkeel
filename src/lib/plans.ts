export type Plan = "none" | "watch" | "fleet";

export const WATCH_LIMITS: Record<Plan, number> = {
  none: 0,
  watch: 1,
  fleet: 5,
};

export function watchLimitForPlan(plan: Plan): number {
  return WATCH_LIMITS[plan];
}

export function planIsPro(plan: Plan): boolean {
  return plan === "watch" || plan === "fleet";
}

export function getWatchProductId(): string {
  return (
    process.env.NEXT_PUBLIC_BACHS_PRODUCT_ID?.trim() ||
    process.env.BACHS_PRODUCT_ID?.trim() ||
    ""
  );
}

export function getFleetProductId(): string {
  return (
    process.env.NEXT_PUBLIC_BACHS_FLEET_PRODUCT_ID?.trim() ||
    process.env.BACHS_FLEET_PRODUCT_ID?.trim() ||
    ""
  );
}

export function getWatchCheckoutHref(): string {
  const productId = getWatchProductId();
  if (!productId) return "";
  return `/checkout?products=${encodeURIComponent(productId)}`;
}

export function getFleetCheckoutHref(): string {
  const productId = getFleetProductId();
  if (!productId) return "";
  return `/checkout?products=${encodeURIComponent(productId)}`;
}

export function planForProductId(productId: string): "watch" | "fleet" {
  const trimmed = productId.trim();
  const fleetId = getFleetProductId();
  if (fleetId && trimmed && trimmed === fleetId) return "fleet";
  return "watch";
}
