import { auth } from "../auth";
import { getEntitlement } from "./entitlements";
import type { Plan } from "./plans";

export type WatchSession =
  | {
      ok: true;
      githubId: string;
      login: string | null;
      email: string | null;
      plan: Plan;
      pro: boolean;
    }
  | { ok: false; status: number; error: string };

export async function requireWatchSession(): Promise<WatchSession> {
  const session = await auth();
  const githubId = session?.user?.githubId?.trim();
  if (!session?.user || !githubId) {
    return { ok: false, status: 401, error: "Sign in with GitHub." };
  }
  const ent = await getEntitlement({
    email: session.user.email,
    githubId,
    login: session.user.login,
  });
  return {
    ok: true,
    githubId,
    login: session.user.login ?? null,
    email: session.user.email ?? null,
    plan: ent.plan,
    pro: ent.pro,
  };
}
