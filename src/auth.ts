import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import type { GitHubProfile } from "next-auth/providers/github";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & {
      login: string | null;
      githubId: string | null;
    };
  }
}

function asGithubProfile(profile: unknown): GitHubProfile | null {
  if (!profile || typeof profile !== "object") return null;
  const p = profile as Record<string, unknown>;
  if (typeof p.login !== "string" || p.id == null) return null;
  return profile as GitHubProfile;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  providers: [GitHub],
  pages: {
    signIn: "/login",
  },
  callbacks: {
    jwt({ token, profile, account }) {
      if (account?.provider === "github") {
        const gh = asGithubProfile(profile);
        if (gh) {
          token.githubId = String(gh.id);
          token.login = gh.login;
        }
      }
      return token;
    },
    session({ session, token }) {
      session.user.githubId =
        typeof token.githubId === "string"
          ? token.githubId
          : typeof token.sub === "string"
            ? token.sub
            : null;
      session.user.login = typeof token.login === "string" ? token.login : null;
      return session;
    },
  },
});
