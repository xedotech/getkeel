import {
  getFleetCheckoutHref,
  getFleetProductId,
  getWatchCheckoutHref,
  getWatchProductId,
} from "./plans";

export {
  getFleetCheckoutHref,
  getFleetProductId,
  getWatchCheckoutHref,
  getWatchProductId,
};

export function getPolarCheckoutHref(): string {
  const productId = process.env.NEXT_PUBLIC_POLAR_PRODUCT_ID?.trim();
  if (productId) {
    return `/checkout?products=${encodeURIComponent(productId)}`;
  }
  const checkoutUrl = process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL?.trim();
  if (checkoutUrl) {
    return checkoutUrl;
  }
  return "";
}

export function getBachsProductId(): string {
  return getWatchProductId();
}

export function getCreemProductId(): string {
  return (
    process.env.NEXT_PUBLIC_CREEM_PRODUCT_ID?.trim() ||
    process.env.CREEM_PRODUCT_ID?.trim() ||
    ""
  );
}

/** Prefers Bachs Watch, then Creem, then Polar. Always a /checkout path when a catalog product id is set. */
export function getCheckoutHref(): string {
  const watchHref = getWatchCheckoutHref();
  if (watchHref) return watchHref;
  const creemProductId = getCreemProductId();
  if (creemProductId) {
    return `/checkout?products=${encodeURIComponent(creemProductId)}`;
  }
  return getPolarCheckoutHref();
}
