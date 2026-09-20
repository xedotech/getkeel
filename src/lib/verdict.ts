import type { Label } from "./score";

/** Production origin. Set NEXT_PUBLIC_APP_URL to this in Vercel so badges and verdicts use the public host. */
export const DEFAULT_PUBLIC_ORIGIN = "https://getkeel.vercel.app";

const LINE: Record<Label, string> = {
  Docked: "Looks launched — a live hull and a log that is not empty.",
  Underway: "Moving, but not fully alongside. Some factors are still light.",
  Drifting: "Thin. A repo exists; a product may not.",
  Vapor: "Reads as a ghost: little depth, no live hull, or a silent log.",
};

export function formatVerdict(input: {
  owner: string;
  repo: string;
  score: number;
  label: Label;
  origin?: string | null;
}): string {
  const origin = (input.origin ?? "").trim().replace(/\/$/, "") || DEFAULT_PUBLIC_ORIGIN;
  const url = `${origin}/r/${input.owner}/${input.repo}`;
  return `${input.owner}/${input.repo} is ${input.label} (${input.score}/100). ${LINE[input.label]} ${url}`;
}
