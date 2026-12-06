import Link from "next/link";

export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-5 pb-24 pt-10">
      <p className="text-xs font-semibold uppercase tracking-[0.32em] text-sea">Launch gate</p>
      <h1 className="display mt-4 text-4xl text-cream sm:text-6xl">Know if the launch is still real.</h1>
      <p className="mt-6 max-w-xl text-lg text-cream-dim">
        Public scan is free. Watch is $9/mo if you already shipped.
      </p>
      <p className="mt-8">
        <Link href="/#pricing" className="text-sea underline underline-offset-4">Pricing</Link>
      </p>
    </div>
  );
}
