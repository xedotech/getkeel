"use server";

import { signIn, signOut } from "../auth";

function safeRedirectTo(value: unknown): string {
  if (typeof value !== "string") return "/account";
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/account";
  return trimmed;
}

export async function signInWithGithub(redirectTo: string | FormData = "/account") {
  const dest = redirectTo instanceof FormData
    ? safeRedirectTo(redirectTo.get("redirectTo"))
    : safeRedirectTo(redirectTo);
  await signIn("github", { redirectTo: dest });
}

export async function signOutToHome() {
  await signOut({ redirectTo: "/" });
}
