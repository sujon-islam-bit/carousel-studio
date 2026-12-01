import { NextResponse } from "next/server";
import { readProjects, createProject } from "@/lib/store";
import { isAuthed } from "@/lib/auth";

export async function GET() {
  if (!(await isAuthed()))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const projects = await readProjects();
  return NextResponse.json({ projects });
}

export async function POST(req) {
  if (!(await isAuthed()))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const project = await createProject({
    name: body.name,
    slides: body.slides,
  });
  return NextResponse.json({ project }, { status: 201 });
}
