import Link from "next/link";
import { auth } from "../auth";
import { signInWithGithub, signOutToHome } from "../lib/auth-actions";

export async function AuthNav() {
  const session = await auth();

  if (!session?.user) {
    return (
      <form action={signInWithGithub}>
        <button type="submit" className="min-h-11 hover:text-cream">
          Sign in
        </button>
      </form>
    );
  }

  const handle = session.user.login ?? session.user.name ?? "account";
  const initial = handle.slice(0, 1).toUpperCase();

  return (
    <div className="flex items-center gap-3">
      <Link href="/account" className="flex items-center gap-2 hover:text-cream" title={handle}>
        {session.user.image ? (
          // GitHub avatar; next/image remote config not required for this header chip.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={session.user.image}
            alt=""
            width={28}
            height={28}
            className="h-7 w-7 object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="flex h-7 w-7 items-center justify-center bg-sea text-xs font-semibold text-ink">
            {initial}
          </span>
        )}
      </Link>
      <form action={signOutToHome}>
        <button type="submit" className="hover:text-cream">
          Sign out
        </button>
      </form>
    </div>
  );
}
