import { Polar } from "@polar-sh/sdk";

function polarServer(): "sandbox" | "production" {
  const raw = process.env.POLAR_SERVER?.trim().toLowerCase();
  return raw === "sandbox" ? "sandbox" : "production";
}

export function getPolar(): Polar {
  const accessToken = process.env.POLAR_ACCESS_TOKEN?.trim();
  if (!accessToken) {
    throw new Error("POLAR_ACCESS_TOKEN is not set");
  }
  return new Polar({
    accessToken,
    server: polarServer(),
  });
}
