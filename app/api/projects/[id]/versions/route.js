import { NextResponse } from "next/server";
import { listVersions, restoreVersion, deleteVersion } from "@/lib/store";
import { isAuthed } from "@/lib/auth";

export async function GET(_req, { params }) {
  if (!(await isAuthed()))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  const versions = await listVersions(id);
  return NextResponse.json({ versions });
}

export async function POST(req, { params }) {
  if (!(await isAuthed()))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  if (!body.versionId)
    return NextResponse.json({ error: "versionId required" }, { status: 400 });
  const project = await restoreVersion(id, body.versionId);
  if (!project)
    return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ project });
}

export async function DELETE(req, { params }) {
  if (!(await isAuthed()))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  const fromQuery = new URL(req.url).searchParams.get("versionId");
  const body = await req.json().catch(() => ({}));
  const versionId = fromQuery || body.versionId;
  if (!versionId)
    return NextResponse.json({ error: "versionId required" }, { status: 400 });
  const ok = await deleteVersion(id, versionId);
  if (!ok) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
