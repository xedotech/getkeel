import { NextResponse } from "next/server";
import { getAppOrigin } from "../../../lib/host";
import { parseRepoInput } from "../../../lib/parse-repo";
import { scanRepo } from "../../../lib/scan";

export const revalidate = 300;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const parsed = parseRepoInput(`${url.searchParams.get("owner") ?? ""}/${url.searchParams.get("repo") ?? ""}`);
  if (!parsed) {
    return NextResponse.json(
      { ok: false, error: "Provide owner and repo query params." },
      { status: 400 },
    );
  }

  const origin = await getAppOrigin();
  const reportUrl = `${origin}/r/${parsed.owner}/${parsed.repo}`;
  const scan = await scanRepo(parsed.owner, parsed.repo);

  if (!scan.ok) {
    return NextResponse.json(
      {
        ok: false,
        launch: "no-go" as const,
        blockers: [],
        score: null,
        label: null,
        url: reportUrl,
        kind: scan.kind,
        message: scan.message,
      },
      { status: scan.status || 502 },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      launch: scan.launch,
      blockers: scan.blockers,
      score: scan.result.score,
      label: scan.result.label,
      url: reportUrl,
    },
    {
      status: 200,
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=60" },
    },
  );
}
