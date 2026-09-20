import { timingSafeEqual } from "node:crypto";
import { listAllWatches } from "../../../../lib/watches";
import { runWatchCheck } from "../../../../lib/watch-check";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function cronAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function GET(request: Request): Promise<Response> {
  if (!process.env.CRON_SECRET?.trim()) {
    console.error("[keel cron] CRON_SECRET is not set");
    return Response.json({ ok: false }, { status: 500 });
  }
  if (!cronAuthorized(request)) {
    return Response.json({ ok: false }, { status: 401 });
  }

  const watches = await listAllWatches();
  let checked = 0;
  let failed = 0;
  for (const watch of watches) {
    try {
      await runWatchCheck(watch);
      checked += 1;
    } catch {
      failed += 1;
      console.log("[keel cron] check failed", { owner: watch.owner, repo: watch.repo });
    }
  }
  return Response.json({ ok: true, total: watches.length, checked, failed });
}
