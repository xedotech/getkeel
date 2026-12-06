import { joinCheckoutUrl, probeCanary } from "./canary";
import { assertSafePublicUrl } from "./safe-url";
import { isValidLiveHomepage } from "./score";
import { scanRepo } from "./scan";
import {
  updateCheckResult,
  webhookPrefix,
  type CanaryStatus,
  type Watch,
  type WatchBlocker,
} from "./watches";
import type { Launch } from "./blockers";

export type WatchCheckSnapshot = {
  lastCheckAt: string;
  lastLaunch: Launch | null;
  lastScore: number | null;
  lastCanary: CanaryStatus;
  lastBlockers: WatchBlocker[];
};

export function shouldAlert(
  prev: { lastLaunch?: Launch | null; lastScore?: number | null },
  next: { lastLaunch: Launch | null; lastScore: number | null; lastCanary: CanaryStatus },
): { alert: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (prev.lastLaunch === "go" && next.lastLaunch === "no-go") {
    reasons.push("launch-no-go");
  }
  if (next.lastCanary === "fail") {
    reasons.push("canary-fail");
  }
  if (
    typeof prev.lastScore === "number" &&
    typeof next.lastScore === "number" &&
    prev.lastScore - next.lastScore >= 10
  ) {
    reasons.push("score-drop");
  }
  return { alert: reasons.length > 0, reasons };
}

export async function runWatchCheck(watch: Watch): Promise<Watch> {
  const snapshot = await collectCheck(watch);
  const { alert, reasons } = shouldAlert(watch, snapshot);
  const saved = await updateCheckResult(watch.id, snapshot);
  const next = saved ?? { ...watch, ...snapshot };

  if (alert && watch.webhookUrl) {
    await postWatchWebhook(watch, snapshot, reasons);
  }
  return next;
}

async function collectCheck(watch: Watch): Promise<WatchCheckSnapshot> {
  const lastCheckAt = new Date().toISOString();
  const scan = await scanRepo(watch.owner, watch.repo);

  if (!scan.ok) {
    return {
      lastCheckAt,
      lastLaunch: "no-go",
      lastScore: null,
      lastCanary: "skip",
      lastBlockers: [{ id: "scan-failed", title: scan.message || "Scan failed" }],
    };
  }

  let lastCanary: CanaryStatus = "skip";
  const path = watch.checkoutPath?.trim();
  const homepage = scan.homepage?.trim() ?? "";
  if (path && homepage && isValidLiveHomepage(homepage)) {
    lastCanary = await probeCanary(joinCheckoutUrl(homepage, path));
  }

  return {
    lastCheckAt,
    lastLaunch: scan.launch,
    lastScore: scan.result.score,
    lastCanary,
    lastBlockers: scan.blockers.map((b) => ({ id: b.id, title: b.title })),
  };
}

export async function postWatchWebhook(
  watch: Watch,
  snapshot: WatchCheckSnapshot,
  reasons: string[],
): Promise<void> {
  const url = watch.webhookUrl;
  if (!url) return;
  let safeUrl: URL;
  try {
    safeUrl = await assertSafePublicUrl(url);
  } catch {
    console.log("[keel watch] webhook blocked by SSRF policy", { host: webhookPrefix(url) });
    return;
  }
  const payload = {
    event: "keel.watch.alert",
    owner: watch.owner,
    repo: watch.repo,
    launch: snapshot.lastLaunch,
    previousLaunch: watch.lastLaunch,
    score: snapshot.lastScore,
    previousScore: watch.lastScore,
    canary: snapshot.lastCanary,
    blockers: snapshot.lastBlockers,
    reasons,
    checkedAt: snapshot.lastCheckAt,
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(safeUrl.toString(), {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "KeelWatch/1.0",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      console.log("[keel watch] webhook post not ok", {
        host: webhookPrefix(url),
        status: res.status,
      });
    }
  } catch {
    console.log("[keel watch] webhook post failed", { host: webhookPrefix(url) });
  } finally {
    clearTimeout(timer);
  }
}
