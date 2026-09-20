import type { Label } from "./score";

export const LABEL_COLORS: Record<Label, string> = {
  Docked: "#3D8B7A",
  Underway: "#3B6B9A",
  Drifting: "#C4A35A",
  Vapor: "#B4453A",
};

export const FACTOR_META: Record<string, { name: string; blurb: string }> = {
  hull: { name: "Live hull", blurb: "Is there a real site, not a GitHub README?" },
  sea: { name: "Recent sea", blurb: "Has anyone pushed in the last few weeks?" },
  depth: { name: "Depth", blurb: "Is the commit log more than a first draft?" },
  rigging: { name: "Rigging", blurb: "Is there a deploy manifest at the root?" },
  crew: { name: "Crew", blurb: "Stars, forks, or more than one contributor." },
  logbook: { name: "Logbook", blurb: "A release, changelog, or a real description." },
};
