import { Creem } from "creem";

function creemServer(): "prod" | "test" {
  const key = process.env.CREEM_API_KEY?.trim() ?? "";
  return key.startsWith("creem_test_") ? "test" : "prod";
}

export function hasCreemApiKey(): boolean {
  return Boolean(process.env.CREEM_API_KEY?.trim());
}

export function getCreem(): Creem {
  const apiKey = process.env.CREEM_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("CREEM_API_KEY is not set");
  }
  return new Creem({
    apiKey,
    server: creemServer(),
  });
}
