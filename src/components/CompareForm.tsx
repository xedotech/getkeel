"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { comparePath, parseRepoInput } from "../lib/parse-repo";

export function CompareForm({
  initialA = "",
  initialB = "",
}: {
  initialA?: string;
  initialB?: string;
}) {
  const router = useRouter();
  const [a, setA] = useState(initialA);
  const [b, setB] = useState(initialB);
  const [error, setError] = useState<string | null>(null);

  function go() {
    const left = parseRepoInput(a);
    const right = parseRepoInput(b);
    if (!left || !right) {
      setError("Paste two GitHub repos — owner/repo or a github.com URL.");
      return;
    }
    setError(null);
    router.push(comparePath(left, right));
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="text-xs uppercase tracking-[0.22em] text-cream-dim" htmlFor="repo-a">
            Hull A
          </label>
          <input
            id="repo-a"
            name="a"
            value={a}
            onChange={(e) => setA(e.target.value)}
            placeholder="owner/repo"
            autoComplete="off"
            spellCheck={false}
            className="mt-2 min-h-12 w-full border border-[rgba(232,225,209,0.22)] bg-[#121612] px-4 font-mono text-sm text-cream placeholder:text-[rgba(232,225,209,0.35)]"
          />
        </div>
        <div>
          <label className="text-xs uppercase tracking-[0.22em] text-cream-dim" htmlFor="repo-b">
            Hull B
          </label>
          <input
            id="repo-b"
            name="b"
            value={b}
            onChange={(e) => setB(e.target.value)}
            placeholder="owner/repo"
            autoComplete="off"
            spellCheck={false}
            className="mt-2 min-h-12 w-full border border-[rgba(232,225,209,0.22)] bg-[#121612] px-4 font-mono text-sm text-cream placeholder:text-[rgba(232,225,209,0.35)]"
          />
        </div>
      </div>
      <button
        type="submit"
        className="min-h-12 w-full bg-cream px-6 text-sm font-semibold tracking-wide text-ink hover:bg-[#f3ecdc] sm:w-auto"
      >
        Compare hulls
      </button>
      {error ? (
        <p className="text-sm text-rust" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
