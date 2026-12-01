import { createHash } from "crypto";
import { cookies } from "next/headers";

export const SALT = "carousel-studio::algo::v1";

export function password() {
  return process.env.STUDIO_PASSWORD || "algo2026";
}

export function authToken() {
  return createHash("sha256").update(password() + SALT).digest("hex");
}

export function authBypass() {
  return (
    process.env.STUDIO_NOAUTH === "1" && process.env.NODE_ENV === "development"
  );
}

export async function isAuthed() {
  if (authBypass()) return true;
  const jar = await cookies();
  return jar.get("studio_auth")?.value === authToken();
}
