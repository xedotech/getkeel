import { unstable_rethrow } from "next/navigation";
import { auth } from "../../auth";
import { createCheckoutSession, hasBachsApiKey } from "../../lib/bachs";
import { getCreem, hasCreemApiKey } from "../../lib/creem";
import { getAppOrigin } from "../../lib/host";
import { getPolar } from "../../lib/polar";
import { planForProductId } from "../../lib/plans";

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function queryProduct(url: URL): string {
  return (
    url.searchParams.get("product")?.trim() ||
    url.searchParams.getAll("products").filter(Boolean)[0]?.trim() ||
    ""
  );
}

function bachsProductId(url: URL): string {
  const fromQuery = queryProduct(url);
  if (fromQuery) return fromQuery;
  return (
    process.env.BACHS_PRODUCT_ID?.trim() ||
    process.env.NEXT_PUBLIC_BACHS_PRODUCT_ID?.trim() ||
    ""
  );
}

function creemProductId(url: URL): string {
  const fromQuery = queryProduct(url);
  if (fromQuery) return fromQuery;
  return (
    process.env.CREEM_PRODUCT_ID?.trim() ||
    process.env.NEXT_PUBLIC_CREEM_PRODUCT_ID?.trim() ||
    ""
  );
}

function emailCapturePage(productId: string, error?: string): Response {
  const escapedProduct = productId
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
  const err = error
    ? `<p style="color:#c44;margin:0 0 12px">${error
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")}</p>`
    : "";
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Keel checkout</title>
  <style>
    body{font-family:ui-sans-serif,system-ui,sans-serif;background:#0b0f14;color:#e8e1d1;margin:0;min-height:100vh;display:grid;place-items:center}
    form{width:min(420px,92vw);border:1px solid rgba(232,225,209,.2);padding:28px;background:#121820}
    label{display:block;font-size:12px;letter-spacing:.12em;text-transform:uppercase;opacity:.7;margin-bottom:8px}
    input{width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid rgba(232,225,209,.35);background:#0b0f14;color:#e8e1d1;font-size:16px}
    button{margin-top:16px;width:100%;padding:12px 14px;border:0;background:#e8e1d1;color:#0b0f14;font-weight:700;cursor:pointer}
    h1{font-size:22px;margin:0 0 8px}
    p.sub{opacity:.7;margin:0 0 20px;line-height:1.4}
  </style>
</head>
<body>
  <form method="GET" action="/checkout">
    <h1>Almost there</h1>
    <p class="sub">Enter the email for your Bachs receipt. No GitHub login required to pay.</p>
    ${err}
    <input type="hidden" name="products" value="${escapedProduct}" />
    <label for="email">Receipt email</label>
    <input id="email" name="email" type="email" required autocomplete="email" placeholder="you@example.com" />
    <button type="submit">Continue to payment</button>
  </form>
</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);

  try {
    const origin = await getAppOrigin();
    const session = await auth();
    const customerEmail = session?.user?.email?.trim() || undefined;
    const githubId = session?.user?.githubId?.trim() || undefined;
    const login = session?.user?.login?.trim() || undefined;
    const successUrl = `${origin}/account?checkout=success`;
    const cancelUrl = `${origin}/account`;

    if (hasBachsApiKey()) {
      const productId = bachsProductId(url);
      if (!productId) {
        return Response.json({ error: "Missing product" }, { status: 400 });
      }

      const emailParam = url.searchParams.get("email")?.trim() || "";
      const bachsEmail =
        customerEmail ||
        (isEmail(emailParam) ? emailParam : undefined) ||
        (login ? `${login}@users.noreply.github.com` : undefined);

      if (!bachsEmail) {
        if (emailParam) {
          return emailCapturePage(productId, "Enter a valid email address.");
        }
        return emailCapturePage(productId);
      }

      const bachsName =
        session?.user?.name?.trim() ||
        login ||
        bachsEmail.split("@")[0]?.trim() ||
        undefined;

      const plan = planForProductId(productId);
      const checkout = await createCheckoutSession({
        productId,
        successUrl,
        cancelUrl,
        customerEmail: bachsEmail,
        customerName: bachsName,
        metadata: {
          ...(githubId ? { githubId } : {}),
          ...(login ? { login } : {}),
          plan,
          productId,
        },
      });
      return Response.redirect(checkout.checkout_url, 302);
    }

    if (hasCreemApiKey()) {
      const productId = creemProductId(url);
      if (!productId) {
        return Response.json({ error: "Missing product" }, { status: 400 });
      }

      const creem = getCreem();
      const checkout = await creem.checkouts.create({
        productId,
        successUrl,
        ...(customerEmail ? { customer: { email: customerEmail } } : {}),
        ...(githubId || login
          ? {
              metadata: {
                ...(githubId ? { githubId } : {}),
                ...(login ? { login } : {}),
              },
            }
          : {}),
      });
      if (!checkout.checkoutUrl) {
        return Response.json({ error: "Checkout URL missing" }, { status: 500 });
      }
      return Response.redirect(checkout.checkoutUrl, 302);
    }

    const products = url.searchParams.getAll("products").filter(Boolean);
    if (products.length === 0) {
      return Response.json({ error: "Missing products in query params" }, { status: 400 });
    }

    const polar = getPolar();
    const externalCustomerId = githubId || login || undefined;
    const result = await polar.checkouts.create({
      products,
      successUrl,
      ...(customerEmail ? { customerEmail } : {}),
      ...(externalCustomerId ? { externalCustomerId } : {}),
    });
    if (!result.url) {
      return Response.json({ error: "Checkout URL missing" }, { status: 500 });
    }
    return Response.redirect(result.url, 302);
  } catch (error) {
    unstable_rethrow(error);
    console.error("[keel checkout]", error);
    return new Response(null, { status: 500 });
  }
}
