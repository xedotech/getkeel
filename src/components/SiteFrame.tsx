import { Suspense } from "react";
import Link from "next/link";
import { AuthNav } from "./AuthNav";

export function SiteFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen">
      <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-6">
        <Link href="/" className="group flex items-center gap-3">
          <KeelMark />
          <span className="display text-xl tracking-tight text-cream">Keel</span>
        </Link>
        <nav className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-cream-dim">
          <Link href="/" className="hover:text-cream">
            Scan
          </Link>
          <Link href="/method" className="hover:text-cream">
            Method
          </Link>
          <Link href="/#pricing" className="hover:text-cream">
            Pricing
          </Link>
          <Suspense fallback={<span className="inline-block h-7 w-16" aria-hidden="true" />}>
            <AuthNav />
          </Suspense>
        </nav>
      </header>
      <main>{children}</main>
      <footer className="mx-auto mt-20 w-full max-w-5xl border-t border-[rgba(232,225,209,0.12)] px-5 py-10 text-sm text-cream-dim">
        <p>Public GitHub plus a homepage GET. No prompt content. No private repos.</p>
        <p className="mt-2">
          Watch is a daily launch check (gate, checkout canary, public secrets) — not a ping farm.
        </p>
      </footer>
    </div>
  );
}

export function KeelMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      className="text-sea"
    >
      <rect x="1" y="1" width="30" height="30" rx="2" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <path
        d="M16 5 L16 21 M8 12 L16 21 L24 12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="square"
      />
      <path d="M7 24 H25" stroke="#B4453A" strokeWidth="1.4" />
    </svg>
  );
}
