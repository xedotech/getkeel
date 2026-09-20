import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto w-full max-w-2xl px-5 pb-24 pt-8">
      <p className="text-xs font-semibold uppercase tracking-[0.32em] text-rust">Off the chart</p>
      <h1 className="display mt-3 text-3xl text-cream">That page is not on the chart.</h1>
      <p className="mt-4 text-cream-dim">
        <Link href="/" className="text-cream underline decoration-sea underline-offset-4">
          Return to the scanner
        </Link>
      </p>
    </div>
  );
}
