import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { WatchDashboard } from "../../components/WatchDashboard";
import { auth } from "../../auth";
import { getEntitlement } from "../../lib/entitlements";
import { getFleetCheckoutHref, getWatchCheckoutHref, watchLimitForPlan } from "../../lib/plans";
import { listWatches, toPublicWatch } from "../../lib/watches";

export const metadata: Metadata = {
  title: "Account",
  description: "Keel Watch dashboard — hulls you already launched.",
};

export const dynamic = "force-dynamic";

function planLabel(plan: "none" | "watch" | "fleet"): string {
  if (plan === "fleet") return "Fleet";
  if (plan === "watch") return "Watch";
  return "Sounding";
}

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  const user = session.user;
  const params = await searchParams;
  const checkoutSuccess = params.checkout === "success";
  const ent = await getEntitlement({
    email: user.email,
    githubId: user.githubId,
    login: user.login,
  });
  const handle = user.login ?? user.name ?? "unknown";
  const watchHref = getWatchCheckoutHref();
  const fleetHref = getFleetCheckoutHref();
  const watches = user.githubId ? await listWatches(user.githubId) : [];
  const limit = watchLimitForPlan(ent.plan);

  return (
    <article className="mx-auto w-full max-w-2xl px-5 pb-24 pt-6">
      <p className="text-xs font-semibold uppercase tracking-[0.32em] text-sea">Watch</p>
      <h1 className="display mt-4 text-4xl text-cream sm:text-5xl">Account</h1>
      <p className="mt-6 max-w-prose text-lg leading-relaxed text-cream-dim">
        Public scans stay free. Watch is the daily gate on a hull you already shipped.
      </p>

      {checkoutSuccess ? (
        <p className="mt-6 border border-sea/40 bg-[#121612] px-4 py-3 text-sm text-sea" role="status">
          {ent.pro
            ? "Payment received. Add a hull to watch."
            : "Payment received. Add a hull to watch. Grant can take a few seconds — refresh if the form is still locked."}
        </p>
      ) : null}

      <dl className="mt-10 grid gap-px bg-[rgba(232,225,209,0.12)]">
        <div className="bg-ink p-5">
          <dt className="text-xs font-semibold uppercase tracking-[0.28em] text-cream-dim">GitHub</dt>
          <dd className="mt-2 font-mono text-cream">@{handle}</dd>
        </div>
        <div className="bg-ink p-5">
          <dt className="text-xs font-semibold uppercase tracking-[0.28em] text-cream-dim">Email</dt>
          <dd className="mt-2 font-mono text-cream">{user.email ?? "not provided"}</dd>
        </div>
        <div className="bg-ink p-5">
          <dt className="text-xs font-semibold uppercase tracking-[0.28em] text-cream-dim">Plan</dt>
          <dd className="mt-2">
            <span className="inline-block border border-sea/50 px-2 py-0.5 font-mono text-sm text-sea">
              {planLabel(ent.plan)}
            </span>
          </dd>
        </div>
      </dl>

      {ent.pro ? (
        <WatchDashboard
          watches={watches.map(toPublicWatch)}
          plan={ent.plan}
          limit={limit}
          fleetHref={fleetHref}
        />
      ) : (
        <section className="mt-10 border border-[rgba(232,225,209,0.14)] bg-[#121612] p-5 sm:p-6">
          <h2 className="display text-2xl text-cream">Watch a launched hull</h2>
          <p className="mt-3 max-w-prose text-cream-dim">
            $9/mo for one hull. Daily launch gate, checkout canary, public-secret check, webhook if
            it goes NO-GO. Public scan stays free. Card via Bachs (USD).
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            {watchHref ? (
              <Link
                href={watchHref}
                className="inline-flex min-h-11 items-center bg-cream px-6 text-sm font-semibold tracking-wide text-ink hover:bg-[#f3ecdc]"
              >
                Watch — $9/mo
              </Link>
            ) : null}
            {fleetHref ? (
              <Link
                href={fleetHref}
                className="inline-flex min-h-11 items-center border border-cream px-6 text-sm font-semibold text-cream hover:bg-cream hover:text-ink"
              >
                Fleet — $30/mo
              </Link>
            ) : (
              <span className="inline-flex min-h-11 items-center border border-[rgba(232,225,209,0.2)] px-6 text-sm text-cream-dim">
                Fleet coming
              </span>
            )}
          </div>
        </section>
      )}

      <p className="mt-10 text-sm text-cream-dim">
        <Link href="/" className="text-cream underline decoration-sea underline-offset-4">
          Back to the scanner
        </Link>
      </p>
    </article>
  );
}
