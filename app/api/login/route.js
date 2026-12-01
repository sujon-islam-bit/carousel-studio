import { NextResponse } from "next/server";
import { password, authToken } from "@/lib/auth";

export async function POST(req) {
  const body = await req.json().catch(() => ({}));
  if (body.password !== password()) {
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set("studio_auth", authToken(), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
