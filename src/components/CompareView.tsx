import Link from "next/link";
import { FACTOR_META, LABEL_COLORS } from "../lib/labels";
import type { ScanOutcome } from "../lib/scan";
import { ScoreHelm } from "./ScoreHelm";

function Side({ scan, fallback }: { scan: ScanOutcome; fallback: string }) {
  if (!scan.ok) {
    return (
      <div className="border border-[rgba(232,225,209,0.12)] p-5">
        <p className="font-mono text-sm text-cream">{fallback}</p>
        <p className="mt-3 text-sm text-rust">{scan.message}</p>
      </div>
    );
  }
  const color = LABEL_COLORS[scan.result.label];
  return (
    <div className="border border-[rgba(232,225,209,0.12)] p-5">
      <Link href={`/r/${scan.owner}/${scan.repo}`} className="font-mono text-sm text-cream hover:underline">
        {scan.fullName}
      </Link>
      <div className="mt-4">
        <ScoreHelm score={scan.result.score} label={scan.result.label} size={200} />
      </div>
      <p className="mt-2 text-center text-xs font-semibold uppercase tracking-[0.22em]" style={{ color }}>
        {scan.result.label} · {scan.result.score}
      </p>
      <p className={`mt-2 text-center text-xs ${scan.launch === "no-go" ? "text-rust" : "text-sea"}`}>
        {scan.launch === "no-go" ? "Launch gate: NO-GO" : "Launch gate: clear"}
      </p>
    </div>
  );
}

export function CompareView({
  a,
  b,
  aRef,
  bRef,
}: {
  a: ScanOutcome;
  b: ScanOutcome;
  aRef: string;
  bRef: string;
}) {
  const ids =
    a.ok && b.ok
      ? a.result.factors.map((f) => f.id)
      : a.ok
        ? a.result.factors.map((f) => f.id)
        : b.ok
          ? b.result.factors.map((f) => f.id)
          : [];

  return (
    <div>
      <div className="grid gap-4 md:grid-cols-2">
        <Side scan={a} fallback={aRef} />
        <Side scan={b} fallback={bRef} />
      </div>

      {ids.length > 0 ? (
        <ol className="mt-10 grid gap-3">
          {ids.map((id) => {
            const meta = FACTOR_META[id];
            const fa = a.ok ? a.result.factors.find((f) => f.id === id) : undefined;
            const fb = b.ok ? b.result.factors.find((f) => f.id === id) : undefined;
            const lead = fa && fb ? fa.points - fb.points : 0;
            return (
              <li key={id} className="border border-[rgba(232,225,209,0.12)] p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="display text-xl text-cream">{meta?.name ?? id}</h3>
                  {fa && fb ? (
                    <span className="font-mono text-xs text-cream-dim">
                      {lead > 0 ? "A leads" : lead < 0 ? "B leads" : "Tied"}
                    </span>
                  ) : null}
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <p className="font-mono text-sm text-sea">
                    A {fa ? `${fa.points}/${fa.max}` : "—"}
                  </p>
                  <p className="font-mono text-sm text-sea">
                    B {fb ? `${fb.points}/${fb.max}` : "—"}
                  </p>
                </div>
                <div className="mt-2 grid gap-2 text-xs text-cream-dim sm:grid-cols-2">
                  <p>{fa?.evidence ?? ""}</p>
                  <p>{fb?.evidence ?? ""}</p>
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}
