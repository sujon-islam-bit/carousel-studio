import { NextResponse } from "next/server";
import { createHmac } from "crypto";
import { isAuthed } from "@/lib/auth";

// Hands the browser a short-lived signed token for the render worker so
// it can upload video + overlay PNG directly to the worker (Vercel's
// function body limit is far below a video file). The worker's master
// token never leaves the server: the browser gets "<exp>.<hmac>".
export async function POST() {
  if (!(await isAuthed()))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = process.env.RENDER_WORKER_URL;
  const token = process.env.RENDER_WORKER_TOKEN;
  if (!url || !token)
    return NextResponse.json(
      { error: "render server not configured" },
      { status: 503 }
    );
  const exp = Date.now() + 10 * 60 * 1000;
  const sig = createHmac("sha256", token).update(String(exp)).digest("hex");
  return NextResponse.json({
    url: url.replace(/\/+$/, ""),
    token: `${exp}.${sig}`,
    exp,
  });
}
