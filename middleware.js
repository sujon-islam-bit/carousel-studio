import { NextResponse } from "next/server";

const SALT = "carousel-studio::algo::v1";

async function expectedToken() {
  const pw = process.env.STUDIO_PASSWORD || "algo2026";
  const data = new TextEncoder().encode(pw + SALT);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function middleware(req) {
  if (
    process.env.STUDIO_NOAUTH === "1" &&
    process.env.NODE_ENV === "development"
  ) {
    return NextResponse.next();
  }
  const { pathname } = req.nextUrl;
  if (
    pathname === "/login" ||
    pathname === "/api/login" ||
    pathname.startsWith("/fonts") ||
    pathname.startsWith("/demo")
  ) {
    return NextResponse.next();
  }
  const cookie = req.cookies.get("studio_auth")?.value;
  if (cookie && cookie === (await expectedToken())) return NextResponse.next();
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
